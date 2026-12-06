import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  clearCustomDataDir,
  defaultDataDir,
  prepareDataDir,
  readCustomDataDir,
  writeCustomDataDir
} from './data-location'

const roots: string[] = []

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'gc-location-'))
  roots.push(dir)
  return dir
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('data-location', () => {
  it('builds the default profile path', () => {
    expect(defaultDataDir('C:\\Users\\demo\\AppData\\Roaming')).toContain('GameCollection')
  })

  it('round-trips a custom location and clears it', () => {
    const root = tempRoot()
    const target = join(root, 'custom data')
    writeCustomDataDir(root, target)
    expect(readCustomDataDir(root)).toBe(target)
    clearCustomDataDir(root)
    expect(readCustomDataDir(root)).toBeNull()
  })

  it('ignores a corrupt pointer instead of throwing', () => {
    const root = tempRoot()
    mkdirSync(root, { recursive: true })
    writeFileSync(join(root, 'data-location.json'), '{not json', 'utf8')
    expect(readCustomDataDir(root)).toBeNull()
  })

  it('creates a usable directory', () => {
    const root = tempRoot()
    const nested = join(root, 'a', 'b')
    expect(prepareDataDir(nested)).toBe(true)
    expect(readCustomDataDir(root)).toBeNull()
  })
})
