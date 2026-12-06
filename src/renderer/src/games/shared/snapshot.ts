import { useEffect, useRef } from 'react'

export interface GameSnapshot<T> {
  version: 1
  elapsed: number
  state: T
}

export function isGameSnapshot<T>(value: unknown): value is GameSnapshot<T> {
  if (!value || typeof value !== 'object') return false
  const snap = value as Partial<GameSnapshot<T>>
  return snap.version === 1 && typeof snap.elapsed === 'number' && snap.state !== undefined
}

export function useSnapshotSaver<T>(
  gameId: string,
  snapshot: GameSnapshot<T> | null,
  enabled: boolean
): void {
  const serialized = snapshot === null ? null : JSON.stringify(snapshot)
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (!enabled || serialized === null || serialized === last.current) return
    last.current = serialized
    void window.arcadeHost.saves
      .save(gameId, JSON.parse(serialized) as unknown)
      .catch(() => undefined)
  }, [enabled, gameId, serialized])
}

export async function clearGameSnapshot(gameId: string): Promise<void> {
  try {
    await window.arcadeHost.saves.clear(gameId)
  } catch {
    // Snapshots are a convenience; a failed cleanup must never break the game.
  }
}
