import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { SnapshotInfo } from '@shared/types'

const MAX_SNAPSHOT_BYTES = 1024 * 1024
const GAME_ID_RE = /^[a-z0-9][a-z0-9.-]{1,63}$/

interface SnapshotEnvelope {
  version: 1
  gameId: string
  updatedAt: number
  data: unknown
}

function snapshotPath(dataDir: string, gameId: string): string | null {
  if (!GAME_ID_RE.test(gameId)) return null
  return join(dataDir, 'saves', `${gameId}.json`)
}

export async function saveSnapshot(
  dataDir: string,
  gameId: string,
  data: unknown
): Promise<{ ok: true } | { ok: false; error: string }> {
  const file = snapshotPath(dataDir, gameId)
  if (!file) return { ok: false, error: '游戏 id 不合法' }

  let payload: string
  try {
    payload = JSON.stringify({
      version: 1,
      gameId,
      updatedAt: Date.now(),
      data
    } satisfies SnapshotEnvelope)
  } catch {
    return { ok: false, error: '快照无法序列化为 JSON' }
  }
  if (Buffer.byteLength(payload, 'utf8') > MAX_SNAPSHOT_BYTES) {
    return { ok: false, error: '快照超过 1 MB 上限' }
  }

  try {
    await fs.mkdir(join(dataDir, 'saves'), { recursive: true })
    await fs.writeFile(file, payload, 'utf8')
    return { ok: true }
  } catch (err) {
    return { ok: false, error: `写入快照失败：${(err as Error).message}` }
  }
}

export async function loadSnapshot(dataDir: string, gameId: string): Promise<unknown | null> {
  const file = snapshotPath(dataDir, gameId)
  if (!file) return null
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8')) as Partial<SnapshotEnvelope>
    if (raw.version === 1 && raw.gameId === gameId && 'data' in raw) {
      return raw.data ?? null
    }
    // Imported games store arbitrary JSON via Arcade.save/load.
    return raw
  } catch {
    return null
  }
}

export async function clearSnapshot(dataDir: string, gameId: string): Promise<void> {
  const file = snapshotPath(dataDir, gameId)
  if (!file) return
  await fs.rm(file, { force: true })
}

export async function listSnapshots(dataDir: string): Promise<Record<string, SnapshotInfo>> {
  const dir = join(dataDir, 'saves')
  const result: Record<string, SnapshotInfo> = {}
  let names: string[]
  try {
    names = await fs.readdir(dir)
  } catch {
    return result
  }
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const gameId = name.slice(0, -5)
    if (!GAME_ID_RE.test(gameId)) continue
    try {
      const file = join(dir, name)
      const stat = await fs.stat(file)
      let updatedAt = stat.mtimeMs
      try {
        const raw = JSON.parse(await fs.readFile(file, 'utf8')) as Partial<SnapshotEnvelope>
        if (raw.version === 1 && typeof raw.updatedAt === 'number') {
          updatedAt = raw.updatedAt
        }
      } catch {
        // Raw imported saves have no envelope; the file mtime is enough.
      }
      result[gameId] = { gameId, updatedAt }
    } catch {
      // Ignore unreadable snapshots.
    }
  }
  return result
}
