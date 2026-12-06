import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { clearSnapshot, listSnapshots, loadSnapshot, saveSnapshot } from './snapshots'

const roots: string[] = []

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'gc-snapshots-'))
  roots.push(dir)
  return dir
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('snapshots', () => {
  it('saves, lists and loads a snapshot', async () => {
    const root = tempRoot()
    expect(await saveSnapshot(root, 'solitaire', { moves: 3, elapsed: 12 })).toEqual({ ok: true })

    const info = await listSnapshots(root)
    expect(info.solitaire?.gameId).toBe('solitaire')
    expect(typeof info.solitaire?.updatedAt).toBe('number')
    expect(await loadSnapshot(root, 'solitaire')).toEqual({ moves: 3, elapsed: 12 })
  })

  it('clears a snapshot', async () => {
    const root = tempRoot()
    await saveSnapshot(root, 'spider', { moves: 1 })
    await clearSnapshot(root, 'spider')
    expect(await loadSnapshot(root, 'spider')).toBeNull()
    expect(await listSnapshots(root)).toEqual({})
  })

  it('rejects unsafe game ids', async () => {
    const root = tempRoot()
    expect((await saveSnapshot(root, '../evil', {})).ok).toBe(false)
    expect(await loadSnapshot(root, '../evil')).toBeNull()
  })

  it('rejects snapshots over 1 MB', async () => {
    const root = tempRoot()
    const result = await saveSnapshot(root, 'huge', { text: 'x'.repeat(1024 * 1024 + 1) })
    expect(result.ok).toBe(false)
  })
})
