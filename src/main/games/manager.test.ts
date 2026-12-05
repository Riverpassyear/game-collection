import { access, mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import { afterEach, describe, expect, it } from 'vitest'
import { GameManager } from './manager'
import { JsonStore } from '../store'

const tempDirs: string[] = []

async function makeTemp(prefix: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

async function setup(): Promise<{ root: string; manager: GameManager }> {
  const root = await makeTemp('arcade-manager-')
  const manager = new GameManager(root, new JsonStore(root), '1.0.0')
  await manager.init()
  return { root, manager }
}

function manifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'demo.one',
    name: '演示游戏',
    version: '1.0.0',
    entry: 'index.html',
    apiVersion: 1,
    category: 'other',
    permissions: ['score'],
    ...overrides
  }
}

async function makeZip(
  data: Record<string, unknown>,
  files: Record<string, string> = { 'index.html': '<!doctype html><title>demo</title>' }
): Promise<string> {
  const dir = await makeTemp('arcade-zip-')
  const zip = new AdmZip()
  zip.addFile('manifest.json', Buffer.from(JSON.stringify(data)))
  for (const [name, body] of Object.entries(files)) {
    zip.addFile(name, Buffer.from(body))
  }
  const file = join(dir, 'game.zip')
  zip.writeZip(file)
  return file
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('GameManager zip install', () => {
  it('installs a package, lists it, and removes its files on uninstall', async () => {
    const { root, manager } = await setup()
    const result = await manager.installZip(await makeZip(manifest()))

    expect(result.ok).toBe(true)
    expect(manager.list().map((game) => game.id)).toEqual(['demo.one'])

    const installed = manager.get('demo.one')
    expect(installed).toBeTruthy()
    const html = await readFile(join(installed!.dir, 'index.html'), 'utf8')
    expect(html).toContain('doctype')

    const removed = await manager.uninstall('demo.one')
    expect(removed.ok).toBe(true)
    expect(manager.get('demo.one')).toBeUndefined()
    await expect(access(join(root, 'games', 'demo.one'))).rejects.toThrow()
  })

  it('replaces an existing install when the same id is imported again', async () => {
    const { manager } = await setup()
    await manager.installZip(await makeZip(manifest()))
    const second = await manager.installZip(
      await makeZip(manifest({ version: '2.0.0' }), {
        'index.html': '<!doctype html><title>v2</title>'
      })
    )

    expect(second.ok).toBe(true)
    expect(manager.get('demo.one')?.manifest.version).toBe('2.0.0')
    const html = await readFile(join(manager.get('demo.one')!.dir, 'index.html'), 'utf8')
    expect(html).toContain('v2')
  })

  it('accepts a package wrapped in a single top-level folder', async () => {
    const { manager } = await setup()
    const dir = await makeTemp('arcade-wrapped-')
    const zip = new AdmZip()
    zip.addFile('demo/manifest.json', Buffer.from(JSON.stringify(manifest())))
    zip.addFile('demo/index.html', Buffer.from('<html></html>'))
    const file = join(dir, 'wrapped.zip')
    zip.writeZip(file)

    const result = await manager.installZip(file)
    expect(result.ok).toBe(true)
    expect(manager.get('demo.one')?.manifest.name).toBe('演示游戏')
  })

  it('rejects an invalid category before touching the install directory', async () => {
    const { root, manager } = await setup()
    const result = await manager.installZip(await makeZip(manifest({ category: 'arcade' })))

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain('manifest.json 校验失败')
      expect(result.error).toContain('category')
      expect(result.error).toContain('arcade')
    }
    expect(manager.list()).toHaveLength(0)
    await expect(access(join(root, 'games', 'demo.one'))).rejects.toThrow()
  })

  it('explains which manifest field is missing', async () => {
    const { manager } = await setup()
    const result = await manager.installZip(
      await makeZip(manifest({ id: undefined, name: undefined }))
    )

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('id 缺失或格式不正确')
  })

  it('reports invalid JSON instead of a generic failure', async () => {
    const { manager } = await setup()
    const dir = await makeTemp('arcade-badjson-')
    const zip = new AdmZip()
    zip.addFile('manifest.json', Buffer.from('{ "id": "demo.one", '))
    zip.addFile('index.html', Buffer.from('<html></html>'))
    const file = join(dir, 'game.zip')
    zip.writeZip(file)

    const result = await manager.installZip(file)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('manifest.json 不是合法 JSON')
  })

  it('rejects a package with no manifest at all', async () => {
    const { manager } = await setup()
    const dir = await makeTemp('arcade-nomanifest-')
    const zip = new AdmZip()
    zip.addFile('index.html', Buffer.from('<html></html>'))
    const file = join(dir, 'game.zip')
    zip.writeZip(file)

    const result = await manager.installZip(file)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('未找到 manifest.json')
  })
})

describe('GameManager folder registration', () => {
  it('registers a development folder without copying it', async () => {
    const { manager } = await setup()
    const folder = await makeTemp('arcade-dev-')
    await mkdir(join(folder, 'assets'), { recursive: true })
    await writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest()))
    await writeFile(join(folder, 'index.html'), '<html></html>')

    const result = await manager.installFolder(folder)
    expect(result.ok).toBe(true)
    const game = manager.get('demo.one')
    expect(game?.source).toBe('folder')
    expect(game?.dir).toBe(folder)

    await manager.uninstall('demo.one')
    // A registered dev folder belongs to the developer: uninstalling must not delete it.
    await expect(access(join(folder, 'manifest.json'))).resolves.toBeUndefined()
  })

  it('refuses a folder that is missing its entry file', async () => {
    const { manager } = await setup()
    const folder = await makeTemp('arcade-dev-broken-')
    await writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest()))

    const result = await manager.installFolder(folder)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('入口文件不存在')
  })
})
