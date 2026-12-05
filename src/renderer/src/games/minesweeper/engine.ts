import { seededRandom } from '../shared/cards'

export type Level = 'easy' | 'medium' | 'hard'

export const LEVELS: Record<Level, { rows: number; cols: number; mines: number; label: string }> = {
  easy: { rows: 9, cols: 9, mines: 10, label: '初级' },
  medium: { rows: 16, cols: 16, mines: 40, label: '中级' },
  hard: { rows: 16, cols: 30, mines: 99, label: '高级' }
}

export interface MineCell {
  mine: boolean
  revealed: boolean
  flagged: boolean
  near: number
}

export interface MineState {
  level: Level
  rows: number
  cols: number
  mines: number
  cells: MineCell[]
  started: boolean
  over: boolean
  won: boolean
  opened: number
  opening: number | null
}

export function newMine(level: Level): MineState {
  const config = LEVELS[level]
  return {
    level,
    rows: config.rows,
    cols: config.cols,
    mines: config.mines,
    cells: Array.from({ length: config.rows * config.cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      near: 0
    })),
    started: false,
    over: false,
    won: false,
    opened: 0,
    opening: null
  }
}

export function neighbors(state: MineState, index: number): number[] {
  const row = Math.floor(index / state.cols)
  const col = index % state.cols
  const result: number[] = []
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue
      const r = row + dr
      const c = col + dc
      if (r >= 0 && r < state.rows && c >= 0 && c < state.cols) result.push(r * state.cols + c)
    }
  }
  return result
}

function seedMines(state: MineState, safe: number): void {
  const excluded = new Set([safe, ...neighbors(state, safe)])
  const pool: number[] = []
  for (let i = 0; i < state.cells.length; i += 1) {
    if (!excluded.has(i)) pool.push(i)
  }
  const random = seededRandom(Date.now())
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  for (const index of pool.slice(0, state.mines)) state.cells[index].mine = true
  state.cells.forEach((cell, index) => {
    cell.near = neighbors(state, index).filter((n) => state.cells[n].mine).length
  })
  state.started = true
  state.opening = safe
}

export function reveal(state: MineState, index: number): MineState {
  if (state.over || state.cells[index].flagged) return state
  const next: MineState = {
    ...state,
    cells: state.cells.map((cell) => ({ ...cell }))
  }
  if (!next.started) {
    if (!next.cells.some((cell) => cell.mine)) seedMines(next, index)
    next.started = true
  }
  const cell = next.cells[index]
  if (cell.revealed) return state
  if (cell.mine) {
    cell.revealed = true
    next.over = true
    next.cells.forEach((item, i) => {
      if (item.mine) next.cells[i] = { ...item, revealed: true }
    })
    return next
  }
  const queue = [index]
  while (queue.length > 0) {
    const current = queue.pop() as number
    const item = next.cells[current]
    if (item.revealed || item.flagged || item.mine) continue
    item.revealed = true
    next.opened += 1
    if (item.near === 0) {
      for (const neighbor of neighbors(next, current)) {
        if (!next.cells[neighbor].revealed) queue.push(neighbor)
      }
    }
  }
  if (next.opened === next.rows * next.cols - next.mines) {
    next.over = true
    next.won = true
  }
  return next
}

export function toggleFlag(state: MineState, index: number): MineState {
  const cell = state.cells[index]
  if (state.over || cell.revealed) return state
  const next = { ...state, cells: state.cells.map((item) => ({ ...item })) }
  next.cells[index].flagged = !cell.flagged
  return next
}

export function remainingMines(state: MineState): number {
  return state.mines - state.cells.filter((cell) => cell.flagged).length
}

/** Replay the same minefield from its opening click. */
export function restartBoard(state: MineState): MineState {
  if (state.opening === null || !state.cells.some((cell) => cell.mine)) return newMine(state.level)
  const cleared: MineState = {
    ...state,
    cells: state.cells.map((cell) => ({ ...cell, revealed: false, flagged: false })),
    started: false,
    over: false,
    won: false,
    opened: 0
  }
  return reveal(cleared, state.opening)
}
