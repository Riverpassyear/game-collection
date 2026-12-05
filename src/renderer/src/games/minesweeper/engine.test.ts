import { describe, expect, it } from 'vitest'
import { LEVELS, newMine, neighbors, remainingMines, restartBoard, reveal, toggleFlag } from './engine'

describe('minesweeper engine', () => {
  it('keeps the first click and its neighbors safe', () => {
    const state = newMine('easy')
    const next = reveal(state, 40)
    expect(next.cells[40].mine).toBe(false)
    expect(next.cells[40].revealed).toBe(true)
    for (const index of neighbors(next, 40)) expect(next.cells[index].mine).toBe(false)
    expect(next.cells.filter((cell) => cell.mine)).toHaveLength(LEVELS.easy.mines)
  })

  it('flood opens empty regions and counts adjacent mines', () => {
    const next = reveal(newMine('easy'), 0)
    expect(next.opened).toBeGreaterThan(1)
    const total = next.cells.length
    expect(next.cells.slice(0, total).every((cell) => (cell.revealed ? !cell.mine : true))).toBe(true)
    for (const cell of next.cells) {
      if (cell.revealed) expect(cell.near).toBeGreaterThanOrEqual(0)
    }
  })

  it('toggles flags without revealing', () => {
    const flagged = toggleFlag(newMine('easy'), 3)
    expect(flagged.cells[3].flagged).toBe(true)
    expect(flagged.cells[3].revealed).toBe(false)
    expect(remainingMines(flagged)).toBe(LEVELS.easy.mines - 1)
    expect(reveal(flagged, 3)).toBe(flagged)
    expect(toggleFlag(flagged, 3).cells[3].flagged).toBe(false)
  })

  it('loses on a mine and exposes every mine', () => {
    const state = reveal(newMine('easy'), 0)
    const mine = state.cells.findIndex((cell) => cell.mine)
    const lost = reveal(state, mine)
    expect(lost.over).toBe(true)
    expect(lost.won).toBe(false)
    expect(lost.cells.filter((cell) => cell.mine).every((cell) => cell.revealed)).toBe(true)
  })

  it('wins when all safe cells are open', () => {
    const start = reveal(newMine('easy'), 0)
    let safe = start
    for (let i = 0; i < safe.cells.length; i += 1) {
      if (!safe.cells[i].mine) safe = reveal(safe, i)
    }
    expect(safe.won).toBe(true)
    expect(safe.over).toBe(true)
    expect(safe.opened).toBe(safe.cells.length - safe.mines)
  })

  it('replays the same minefield from the opening click', () => {
    const first = reveal(newMine('easy'), 40)
    const mineMap = first.cells.map((cell) => cell.mine)
    const mine = first.cells.findIndex((cell) => cell.mine)
    const lost = reveal(first, mine)
    const replay = restartBoard(lost)
    expect(replay.cells.map((cell) => cell.mine)).toEqual(mineMap)
    expect(replay.over).toBe(false)
    expect(replay.won).toBe(false)
    expect(replay.cells[40].revealed).toBe(true)
    expect(replay.opened).toBe(first.opened)
    expect(replay.cells.some((cell) => cell.flagged)).toBe(false)
  })
})
