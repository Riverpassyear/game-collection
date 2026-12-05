import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import AdmZip from 'adm-zip'
import type {
  GameManifest,
  InstalledGame,
  InstallOutcome
} from '@shared/types'
import { logWarn } from '../logger'
import { JsonStore } from '../store'
import {
  MAX_PACKAGE_BYTES,
  MAX_PACKAGE_FILES,
  compareVersions,
  normalizeEntryName,
  validateManifest
} from './manifest'

export interface StoredGame {
  id: string
  dir: string
  source: 'zip' | 'folder'
  installedAt: number
  manifest: GameManifest
}

async function exists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

async function moveDir(src: string, dest: string): Promise<void> {
  try {
    await fs.rename(src, dest)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EXDEV') {
      await fs.cp(src, dest, { recursive: true })
      await fs.rm(src, { recursive: true, force: true })
      return
    }
    throw err
  }
}

function encodeRelPath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .split('/')
    .map(encodeURIComponent)
    .join('/')
}

export class GameManager {
  private games = new Map<string, StoredGame>()
  private readonly gamesDir: string

  constructor(
    private readonly dataDir: string,
    private readonly store: JsonStore,
    private readonly appVersion: string
  ) {
    this.gamesDir = join(dataDir, 'games')
  }

  async init(): Promise<void> {
    await fs.mkdir(this.gamesDir, { recursive: true })
    const stored = await this.store.read<StoredGame[]>('installed.json', [])
    for (const rec of stored) {
      try {
        if (!rec || typeof rec.id !== 'string' || typeof rec.dir !== 'string') continue
        const check = await this.readManifestCheck(rec.dir)
        if (!check.ok || check.manifest.id !== rec.id) {
          logWarn('skipping broken game record', {
            id: rec.id,
            dir: rec.dir,
            reason: check.ok ? 'manifest id 与记录不一致' : check.error
          })
          continue
        }
        const manifest = check.manifest
        this.games.set(rec.id, {
          id: rec.id,
          dir: rec.dir,
          source: rec.source === 'folder' ? 'folder' : 'zip',
          installedAt: rec.installedAt || Date.now(),
          manifest
        })
      } catch {
        // Drop broken entries — the folder may have been moved or deleted.
      }
    }
    await this.persist()
  }

  list(): InstalledGame[] {
    return [...this.games.values()]
      .sort((a, b) => b.installedAt - a.installedAt)
      .map((rec) => this.toPublic(rec))
  }

  get(id: string): StoredGame | undefined {
    return this.games.get(id)
  }

  async installZip(zipPath: string): Promise<InstallOutcome> {
    let zip: AdmZip
    try {
      zip = new AdmZip(zipPath)
    } catch {
      return { ok: false, error: '无法读取该压缩包，请确认文件完整' }
    }

    const rawEntries = zip.getEntries().filter((e) => !e.isDirectory)
    if (rawEntries.length === 0) return { ok: false, error: '压缩包是空的' }
    if (rawEntries.length > MAX_PACKAGE_FILES) {
      return { ok: false, error: `文件数量超过上限（${MAX_PACKAGE_FILES}）` }
    }

    interface SafeEntry {
      entry: AdmZip.IZipEntry
      normalized: string
    }
    const entries: SafeEntry[] = []
    let total = 0
    for (const entry of rawEntries) {
      const norm = normalizeEntryName(entry.entryName)
      if (!norm) return { ok: false, error: `压缩包包含非法路径：${entry.entryName}` }
      const parts = norm.split('/')
      if (parts[0] === '__MACOSX') continue
      if (parts[parts.length - 1].startsWith('._')) continue
      total += entry.header.size
      if (total > MAX_PACKAGE_BYTES) {
        return { ok: false, error: '解压后体积超过 80 MB 上限' }
      }
      entries.push({ entry, normalized: norm })
    }
    if (entries.length === 0) return { ok: false, error: '压缩包内没有可安装的文件' }

    const hasRootManifest = entries.some((e) => e.normalized === 'manifest.json')
    let root = ''
    if (!hasRootManifest) {
      const candidates = entries.filter((e) => {
        const parts = e.normalized.split('/')
        return parts.length === 2 && parts[1] === 'manifest.json'
      })
      const prefixes = new Set(candidates.map((e) => e.normalized.split('/')[0]))
      if (prefixes.size !== 1) {
        return { ok: false, error: '未找到 manifest.json（应在根目录或唯一的子目录中）' }
      }
      root = [...prefixes][0]
      if (entries.some((e) => !e.normalized.startsWith(`${root}/`))) {
        return { ok: false, error: '压缩包内只能包含一个游戏包目录' }
      }
    }

    const temp = await fs.mkdtemp(join(this.dataDir, 'install-'))
    try {
      const tempRoot = resolve(temp)
      for (const { entry, normalized } of entries) {
        const rel = root ? normalized.slice(root.length + 1) : normalized
        if (!rel) continue
        const dest = resolve(tempRoot, rel)
        if (dest !== tempRoot && !dest.startsWith(tempRoot + sep)) {
          throw new Error('路径越界')
        }
        const data = entry.getData()
        if (data.length > MAX_PACKAGE_BYTES) throw new Error('单个文件过大')
        await fs.mkdir(dirname(dest), { recursive: true })
        await fs.writeFile(dest, data)
      }
      return await this.finishInstall(temp, 'zip')
    } catch (err) {
      await fs.rm(temp, { recursive: true, force: true }).catch(() => undefined)
      return { ok: false, error: `安装失败：${(err as Error).message}` }
    }
  }

  async installFolder(folder: string): Promise<InstallOutcome> {
    const abs = resolve(folder)
    const manifestCheck = await this.readManifestCheck(abs)
    if (!manifestCheck.ok) return { ok: false, error: manifestCheck.error }
    const manifest = manifestCheck.manifest

    const check = await this.checkPackageFiles(abs, manifest)
    if (!check.ok) return check

    const existing = this.games.get(manifest.id)
    if (existing && existing.source === 'zip') {
      return { ok: false, error: `已安装同 ID 的游戏「${existing.manifest.name}」，请先卸载` }
    }
    if (existing && resolve(existing.dir) !== abs) {
      return { ok: false, error: `该 ID 已注册到其他文件夹：${existing.dir}` }
    }

    const rec: StoredGame = {
      id: manifest.id,
      dir: abs,
      source: 'folder',
      installedAt: Date.now(),
      manifest
    }
    this.games.set(rec.id, rec)
    await this.persist()
    return { ok: true, game: this.toPublic(rec) }
  }

  async installBundled(folder: string): Promise<InstallOutcome> {
    const abs = resolve(folder)
    const manifestCheck = await this.readManifestCheck(abs)
    if (!manifestCheck.ok) {
      return { ok: false, error: `内置示例游戏包不完整：${manifestCheck.error}` }
    }
    const manifest = manifestCheck.manifest

    const existing = this.games.get(manifest.id)
    if (existing) return { ok: true, game: this.toPublic(existing) }

    const temp = await fs.mkdtemp(join(this.dataDir, 'install-'))
    try {
      for (const name of await fs.readdir(abs)) {
        await fs.cp(join(abs, name), join(temp, name), { recursive: true })
      }
      return await this.finishInstall(temp, 'zip')
    } catch (err) {
      await fs.rm(temp, { recursive: true, force: true }).catch(() => undefined)
      return { ok: false, error: `安装示例游戏失败：${(err as Error).message}` }
    }
  }

  async uninstall(id: string): Promise<{ ok: boolean; error?: string }> {
    const rec = this.games.get(id)
    if (!rec) return { ok: false, error: '未找到该游戏' }
    if (rec.source === 'zip') {
      await fs.rm(rec.dir, { recursive: true, force: true }).catch(() => undefined)
    }
    this.games.delete(id)
    await this.persist()
    return { ok: true }
  }

  private async finishInstall(
    tempDir: string,
    source: 'zip' | 'folder'
  ): Promise<InstallOutcome> {
    const manifestCheck = await this.readManifestCheck(tempDir)
    if (!manifestCheck.ok) return { ok: false, error: manifestCheck.error }
    const manifest = manifestCheck.manifest

    const check = await this.checkPackageFiles(tempDir, manifest)
    if (!check.ok) return check

    const folderGame = [...this.games.values()].find(
      (g) => g.id === manifest.id && g.source === 'folder'
    )
    if (folderGame) {
      return { ok: false, error: `该 ID 已注册为本地开发游戏：${folderGame.dir}` }
    }

    const target = join(this.gamesDir, manifest.id)
    const backup = `${target}.old-${randomUUID()}`
    const hadTarget = await exists(target)
    try {
      if (hadTarget) await fs.rename(target, backup)
      await fs.mkdir(this.gamesDir, { recursive: true })
      try {
        await moveDir(tempDir, target)
      } catch (err) {
        if (hadTarget) await fs.rename(backup, target).catch(() => undefined)
        throw err
      }
      if (hadTarget) await fs.rm(backup, { recursive: true, force: true }).catch(() => undefined)
    } catch (err) {
      return { ok: false, error: `写入游戏目录失败：${(err as Error).message}` }
    }

    const rec: StoredGame = {
      id: manifest.id,
      dir: target,
      source,
      installedAt: Date.now(),
      manifest
    }
    this.games.set(rec.id, rec)
    await this.persist()
    return { ok: true, game: this.toPublic(rec) }
  }

  private async checkPackageFiles(
    dir: string,
    manifest: GameManifest
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!(await exists(resolve(dir, manifest.entry)))) {
      return { ok: false, error: `入口文件不存在：${manifest.entry}` }
    }
    if (manifest.icon && !(await exists(resolve(dir, manifest.icon)))) {
      return { ok: false, error: `图标文件不存在：${manifest.icon}` }
    }
    if (manifest.minAppVersion && compareVersions(this.appVersion, manifest.minAppVersion) < 0) {
      return {
        ok: false,
        error: `该游戏需要应用版本 ${manifest.minAppVersion} 或更高（当前 ${this.appVersion}）`
      }
    }
    return { ok: true }
  }

  private async readManifestCheck(
    dir: string
  ): Promise<{ ok: true; manifest: GameManifest } | { ok: false; error: string }> {
    const manifestPath = join(dir, 'manifest.json')
    let stat: Awaited<ReturnType<typeof fs.stat>>
    try {
      stat = await fs.stat(manifestPath)
    } catch {
      return { ok: false, error: '缺少 manifest.json（应位于游戏包根目录）' }
    }
    if (!stat.isFile()) {
      return { ok: false, error: 'manifest.json 不是文件' }
    }
    if (stat.size > 256 * 1024) {
      return { ok: false, error: 'manifest.json 超过 256 KB 上限' }
    }

    let raw: unknown
    try {
      raw = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
    } catch (err) {
      return {
        ok: false,
        error: `manifest.json 不是合法 JSON：${(err as Error).message}`
      }
    }

    const result = validateManifest(raw)
    if (!result.ok || !result.manifest) {
      return {
        ok: false,
        error: `manifest.json 校验失败：${result.error ?? '未知错误'}`
      }
    }
    return { ok: true, manifest: result.manifest }
  }

  private toPublic(rec: StoredGame): InstalledGame {
    const manifest = rec.manifest
    const icon = manifest.icon
      ? `arcade-game://${rec.id}/${encodeRelPath(manifest.icon)}?v=${encodeURIComponent(manifest.version)}`
      : null
    return {
      id: rec.id,
      name: manifest.name,
      version: manifest.version,
      author: manifest.author,
      description: manifest.description,
      category: manifest.category ?? 'other',
      iconUrl: icon,
      entry: manifest.entry,
      installedAt: rec.installedAt,
      source: rec.source,
      dev: rec.source === 'folder'
    }
  }

  private async persist(): Promise<void> {
    await this.store.write('installed.json', [...this.games.values()])
  }
}
