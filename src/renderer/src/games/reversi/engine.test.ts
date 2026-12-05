import { describe, expect, it } from 'vitest'
import { BLACK, WHITE, bestMove, counts, flips, initial, legalMoves, place } from './engine'

describe('reversi engine', () => {
  it('sets up the classic opening', () => {
    const state = initial()
    expect(state.turn).toBe(BLACK)
    expect(counts(state.board)).toEqual({ black: 2, white: 2 })
    expect(legalMoves(state.board, BLACK).sort((a, b) => a - b)).toEqual([19, 26, 37, 44])
  })

  it('flips the sandwiched discs', () => {
    const state = initial()
    expect(flips(state.board, 19, BLACK)).toEqual([27])
    const next = place(state, 19)
    expect(next.board[19]).toBe(BLACK)
    expect(next.board[27]).toBe(BLACK)
    expect(next.turn).toBe(WHITE)
    expect(counts(next.board)).toEqual({ black: 4, white: 1 })
  })

  it('rejects illegal placements', () => {
    const state = initial()
    expect(place(state, 0)).toBe(state)
    expect(place(state, 27)).toBe(state)
  })

  it('passes back when the opponent has no move', () => {
    const board: ReturnType<typeof initial>['board'] = Array.from({ length: 64 }, () => BLACK)
    board[0] = 0
    board[1] = 0
    board[8] = 0
    board[9] = WHITE
    board[19] = 0
    board[20] = WHITE
    board[21] = BLACK
    const passed = place({ ...initial(), board, turn: BLACK }, 1)
    expect(passed.over).toBe(false)
    expect(passed.turn).toBe(BLACK)
    expect(passed.passed).toBe(true)
  })

  it('ends when the board is full', () => {
    const board: ReturnType<typeof initial>['board'] = Array.from({ length: 64 }, () => BLACK)
    board[0] = 0
    board[1] = WHITE
    const done = place({ ...initial(), board, turn: BLACK }, 0)
    expect(done.over).toBe(true)
  })

  it('offers a legal move for the computer', () => {
    const state = initial()
    const move = bestMove(state, 2)
    expect(move).not.toBeNull()
    expect(legalMoves(state.board, BLACK)).toContain(move)
  })
})
