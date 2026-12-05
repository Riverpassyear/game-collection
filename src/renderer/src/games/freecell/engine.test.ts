import { describe, expect, it } from 'vitest'
import type { Card } from '../shared/cards'
import {
  autoFinish,
  canStack,
  emptyFoundation,
  move,
  newFree,
  sendToFoundation,
  undo,
  type FreeState
} from './engine'

const card = (suit: Card['suit'], rank: number, id = `${suit}${rank}`): Card => ({ id, suit, rank })

function stateWith(tableau: Card[][], free: (Card | null)[] = [null, null, null, null]): FreeState {
  return { tableau, free, foundation: emptyFoundation(), moves: 0, history: [], won: false }
}

describe('freecell engine', () => {
  it('deals 52 cards into eight columns', () => {
    const state = newFree(3)
    expect(state.tableau.map((col) => col.length)).toEqual([7, 7, 7, 7, 6, 6, 6, 6])
    expect(state.tableau.flat()).toHaveLength(52)
  })

  it('stacks descending and alternating colors', () => {
    expect(canStack(card('♥', 5), card('♠', 6))).toBe(true)
    expect(canStack(card('♦', 5), card('♣', 6))).toBe(true)
    expect(canStack(card('♥', 5), card('♦', 6))).toBe(false)
    expect(canStack(card('♠', 5), card('♠', 6))).toBe(false)
  })

  it('moves an ace to its foundation', () => {
    const state = stateWith([[card('♠', 1)], [], [], [], [], [], [], []])
    const next = move(state, { kind: 'tableau', col: 0, index: 0 }, { kind: 'foundation', suit: '♠' })
    expect(next.foundation['♠']).toHaveLength(1)
    expect(next.tableau[0]).toHaveLength(0)
    expect(next.moves).toBe(1)
  })

  it('parks a card in a free cell and takes it back', () => {
    const state = stateWith([[card('♠', 9)], [], [], [], [], [], [], []])
    const parked = move(state, { kind: 'tableau', col: 0, index: 0 }, { kind: 'free', index: 0 })
    expect(parked.free[0]?.rank).toBe(9)
    expect(parked.tableau[0]).toHaveLength(0)
    const back = move(parked, { kind: 'free', index: 0 }, { kind: 'tableau', col: 0 })
    expect(back.tableau[0]).toHaveLength(1)
    expect(back.free[0]).toBeNull()
  })

  it('allows a multi-card run within capacity', () => {
    const run = [card('♥', 5), card('♠', 4), card('♦', 3)]
    const state = stateWith([[card('♣', 8), ...run], [], [], [], [], [], [], []])
    const next = move(state, { kind: 'tableau', col: 0, index: 1 }, { kind: 'tableau', col: 1 })
    expect(next.tableau[1]).toHaveLength(3)
    expect(next.tableau[0]).toHaveLength(1)
  })

  it('rejects a long run when no free cell or empty column is available', () => {
    const run = Array.from({ length: 6 }, (_, i) => card('♥', 10 - i, `run${i}`))
    const filler = [card('♣', 2, 'f1'), card('♣', 3, 'f2'), card('♣', 4, 'f3'), card('♣', 5, 'f4'), card('♣', 6, 'f5'), card('♣', 7, 'f6'), card('♣', 8, 'f7')]
    const state = stateWith(
      [[card('♣', 13, 'base'), ...run], [filler[0]], [filler[1]], [filler[2]], [filler[3]], [filler[4]], [filler[5]], [filler[6]]],
      [card('♠', 13, 'a'), card('♥', 13, 'b'), card('♦', 13, 'c'), card('♣', 12, 'd')]
    )
    const next = move(state, { kind: 'tableau', col: 0, index: 1 }, { kind: 'tableau', col: 1 })
    expect(next).toBe(state)
  })

  it('undo restores the previous layout', () => {
    const state = stateWith([[card('♠', 9)], [], [], [], [], [], [], []])
    const parked = move(state, { kind: 'tableau', col: 0, index: 0 }, { kind: 'free', index: 0 })
    const back = undo(parked)
    expect(back.tableau[0]).toHaveLength(1)
    expect(back.free[0]).toBeNull()
  })

  it('refuses a non-sequential foundation move', () => {
    const state = stateWith([[card('♠', 9)], [], [], [], [], [], [], []])
    expect(sendToFoundation(state, { kind: 'tableau', col: 0, index: 0 })).toBe(state)
  })

  it('auto finish drains ready cards', () => {
    const state = stateWith([[card('♠', 1)], [card('♠', 2)], [], [], [], [], [], []])
    const next = autoFinish(state)
    expect(next.foundation['♠']).toHaveLength(2)
    expect(next.tableau[0]).toHaveLength(0)
    expect(next.tableau[1]).toHaveLength(0)
  })
})