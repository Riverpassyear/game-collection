import { describe, expect, it } from 'vitest'
import type { Card } from '../shared/cards'
import { canPick, dealStock, isRun, move, newSpider, undo, type SpiderState } from './engine'

const card = (suit: Card['suit'], rank: number, id = `${suit}${rank}`): Card => ({ id, suit, rank })

function column(cards: Card[], down = 0) {
  return { cards, down }
}

function fake(cols: ReturnType<typeof column>[], stock: Card[] = []): SpiderState {
  return { cols, stock, done: 0, moves: 0, suits: 1, history: [], won: false }
}

describe('spider engine', () => {
  it('deals 54 tableau cards and 50 stock cards', () => {
    const state = newSpider(11, 1)
    expect(state.cols.map((col) => col.cards.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5])
    expect(state.cols.flatMap((col) => col.cards)).toHaveLength(54)
    expect(state.stock).toHaveLength(50)
    expect(state.cols.every((col) => col.down === col.cards.length - 1)).toBe(true)
  })

  it('recognises same-suit descending runs only', () => {
    expect(isRun([card('♠', 5), card('♠', 4), card('♠', 3)])).toBe(true)
    expect(isRun([card('♠', 5), card('♥', 4)])).toBe(false)
    expect(isRun([card('♠', 5), card('♠', 7)])).toBe(false)
  })

  it('cannot pick face-down cards or mixed runs', () => {
    const state = fake([
      column([card('♠', 9), card('♠', 8), card('♥', 7)], 1),
      column([card('♠', 10)])
    ])
    expect(canPick(state, 0, 1)).toBe(false)
    expect(canPick(state, 0, 1)).toBe(false)
    expect(canPick(state, 1, 0)).toBe(true)
  })

  it('moves a run onto the next rank', () => {
    const state = fake([
      column([card('♠', 9), card('♠', 8)]),
      column([card('♥', 10)])
    ])
    const next = move(state, 0, 0, 1)
    expect(next.cols[1].cards).toHaveLength(3)
    expect(next.cols[0].cards).toHaveLength(0)
    expect(next.moves).toBe(1)
  })

  it('rejects a move onto the wrong rank', () => {
    const state = fake([column([card('♠', 8)]), column([card('♥', 10)])])
    expect(move(state, 0, 0, 1)).toBe(state)
  })

  it('clears a completed K to A run', () => {
    const run = Array.from({ length: 12 }, (_, index) => card('♠', 13 - index, `k${index}`))
    const state = fake([
      column(run),
      column([card('♠', 1, 'ace')]),
      ...Array.from({ length: 8 }, (_, i) => column([card('♣', 13 - i, `c${i}`)]))
    ])
    const next = move(state, 1, 0, 0)
    expect(next.done).toBe(1)
    expect(next.cols[0].cards).toHaveLength(0)
  })

  it('deals ten cards from the stock', () => {
    const state = newSpider(4, 2)
    const next = dealStock(state)
    expect(next.stock).toHaveLength(40)
    expect(next.cols.every((col) => col.cards.length >= 6)).toBe(true)
    expect(next.moves).toBe(1)
  })

  it('undo restores the previous position', () => {
    const state = fake([column([card('♠', 9)]), column([card('♥', 10)])])
    const moved = move(state, 0, 0, 1)
    const back = undo(moved)
    expect(back.cols[0].cards).toHaveLength(1)
    expect(back.cols[1].cards).toHaveLength(1)
  })
})
