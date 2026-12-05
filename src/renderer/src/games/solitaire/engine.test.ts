import { describe, expect, it } from 'vitest'
import {
  applyMove,
  autoFinish,
  canAutoFinish,
  canPlaceOnFoundation,
  canStack,
  emptyFoundations,
  newGame,
  undo,
  type Card,
  type GameSnapshot,
  type GameState,
  type Suit
} from './engine'

function card(suit: Suit, rank: number): Card {
  return { id: `${suit}-${rank}`, suit, rank }
}

function makeState(
  patch: Partial<GameSnapshot> & { drawCount?: 1 | 3 } = {}
): GameState {
  return {
    stock: [],
    waste: [],
    foundations: emptyFoundations(),
    tableau: Array.from({ length: 7 }, () => ({ hidden: [], cards: [] })),
    score: 0,
    moves: 0,
    drawCount: 1,
    history: [],
    won: false,
    ...patch
  }
}

describe('newGame', () => {
  it('deals 7 piles with the classic 1..7 layout', () => {
    const game = newGame(1234)
    expect(game.stock).toHaveLength(24)
    expect(game.waste).toHaveLength(0)
    game.tableau.forEach((pile, index) => {
      expect(pile.hidden).toHaveLength(index)
      expect(pile.cards).toHaveLength(1)
    })
    const all = [
      ...game.stock,
      ...game.tableau.flatMap((pile) => [...pile.hidden, ...pile.cards])
    ]
    expect(new Set(all.map((c) => c.id)).size).toBe(52)
  })

  it('is deterministic for the same seed', () => {
    expect(newGame(42).stock.map((c) => c.id)).toEqual(newGame(42).stock.map((c) => c.id))
    expect(newGame(42).stock.map((c) => c.id)).not.toEqual(newGame(43).stock.map((c) => c.id))
  })
})

describe('drawing', () => {
  it('draws one card at a time by default', () => {
    const game = newGame(7, 1)
    const next = applyMove(game, { type: 'draw' })
    expect(next.waste).toHaveLength(1)
    expect(next.stock).toHaveLength(23)
    expect(next.waste[0].id).toBe(game.stock[game.stock.length - 1].id)
  })

  it('draws three cards when configured', () => {
    const game = newGame(7, 3)
    const next = applyMove(game, { type: 'draw' })
    expect(next.waste).toHaveLength(3)
    expect(next.stock).toHaveLength(21)
  })

  it('recycles the waste pile in the original order', () => {
    let game = newGame(99, 3)
    for (let i = 0; i < 8; i++) game = applyMove(game, { type: 'draw' })
    expect(game.stock).toHaveLength(0)
    expect(game.waste).toHaveLength(24)
    const firstPass = game.waste.map((c) => c.id)

    game = applyMove(game, { type: 'draw' })
    expect(game.waste).toHaveLength(0)
    expect(game.stock).toHaveLength(24)

    game = applyMove(game, { type: 'draw' })
    expect(game.waste).toHaveLength(3)
    expect(game.waste.slice(-3).map((c) => c.id)).toEqual(firstPass.slice(0, 3))
  })

  it('does nothing when stock and waste are empty', () => {
    const game = makeState()
    expect(applyMove(game, { type: 'draw' })).toBe(game)
  })
})

describe('stacking rules', () => {
  it('allows alternating colours in descending order', () => {
    expect(canStack(card('hearts', 7), card('spades', 8))).toBe(true)
    expect(canStack(card('spades', 7), card('diamonds', 8))).toBe(true)
    expect(canStack(card('hearts', 7), card('diamonds', 8))).toBe(false)
    expect(canStack(card('hearts', 9), card('spades', 8))).toBe(false)
  })

  it('only allows kings on empty piles', () => {
    expect(canStack(card('spades', 13), undefined)).toBe(true)
    expect(canStack(card('spades', 12), undefined)).toBe(false)
  })

  it('builds foundations from ace upwards', () => {
    expect(canPlaceOnFoundation(card('clubs', 1), [])).toBe(true)
    expect(canPlaceOnFoundation(card('clubs', 2), [])).toBe(false)
    expect(canPlaceOnFoundation(card('clubs', 2), [card('clubs', 1)])).toBe(true)
  })
})

describe('moves', () => {
  it('moves a stack and flips the newly exposed card', () => {
    const game = makeState({
      tableau: [
        { hidden: [card('spades', 9)], cards: [card('hearts', 8)] },
        { hidden: [], cards: [card('clubs', 9)] },
        ...Array.from({ length: 5 }, () => ({ hidden: [], cards: [] }))
      ]
    })
    const next = applyMove(game, { type: 'tableau-to-tableau', from: 0, index: 0, to: 1 })
    expect(next).not.toBe(game)
    expect(next.tableau[1].cards.map((c) => c.id)).toEqual(['clubs-9', 'hearts-8'])
    expect(next.tableau[0].cards.map((c) => c.id)).toEqual(['spades-9'])
    expect(next.tableau[0].hidden).toHaveLength(0)
    expect(next.score).toBe(5)
  })

  it('rejects an illegal tableau move without producing a new state', () => {
    const game = makeState({
      tableau: [
        { hidden: [], cards: [card('hearts', 8)] },
        { hidden: [], cards: [card('diamonds', 9)] },
        ...Array.from({ length: 5 }, () => ({ hidden: [], cards: [] }))
      ]
    })
    expect(
      applyMove(game, { type: 'tableau-to-tableau', from: 0, index: 0, to: 1 })
    ).toBe(game)
  })

  it('moves waste cards to the tableau', () => {
    const game = makeState({
      waste: [card('hearts', 7)],
      tableau: [
        { hidden: [], cards: [card('spades', 8)] },
        ...Array.from({ length: 6 }, () => ({ hidden: [], cards: [] }))
      ]
    })
    const next = applyMove(game, { type: 'waste-to-tableau', pile: 0 })
    expect(next.waste).toHaveLength(0)
    expect(next.tableau[0].cards.map((c) => c.id)).toEqual(['spades-8', 'hearts-7'])
    expect(next.score).toBe(5)
  })

  it('moves cards to the foundation from waste and tableau', () => {
    let game = makeState({ waste: [card('spades', 1)] })
    game = applyMove(game, { type: 'waste-to-foundation', suit: 'spades' })
    expect(game.foundations.spades.map((c) => c.rank)).toEqual([1])
    expect(game.score).toBe(10)

    game = makeState({
      foundations: { ...emptyFoundations(), spades: [card('spades', 1)] },
      tableau: [
        { hidden: [card('clubs', 5)], cards: [card('spades', 2)] },
        ...Array.from({ length: 6 }, () => ({ hidden: [], cards: [] }))
      ]
    })
    game = applyMove(game, { type: 'tableau-to-foundation', from: 0 })
    expect(game.foundations.spades.map((c) => c.rank)).toEqual([1, 2])
    expect(game.tableau[0].cards.map((c) => c.id)).toEqual(['clubs-5'])
    expect(game.score).toBe(15)
  })

  it('detects a win once all foundations reach king', () => {
    const foundations = {
      spades: Array.from({ length: 12 }, (_, i) => card('spades', i + 1)),
      hearts: Array.from({ length: 13 }, (_, i) => card('hearts', i + 1)),
      diamonds: Array.from({ length: 13 }, (_, i) => card('diamonds', i + 1)),
      clubs: Array.from({ length: 13 }, (_, i) => card('clubs', i + 1))
    }
    const game = makeState({
      foundations,
      tableau: [
        { hidden: [], cards: [card('spades', 13)] },
        ...Array.from({ length: 6 }, () => ({ hidden: [], cards: [] }))
      ]
    })
    const next = applyMove(game, { type: 'tableau-to-foundation', from: 0 })
    expect(next.won).toBe(true)
  })
})

describe('undo', () => {
  it('restores the previous position', () => {
    const game = newGame(2024, 3)
    const afterDraw = applyMove(game, { type: 'draw' })
    const restored = undo(afterDraw)
    expect(restored.stock).toHaveLength(24)
    expect(restored.waste).toHaveLength(0)
    expect(restored.history).toHaveLength(0)
    expect(restored.moves).toBe(0)
  })

  it('is a no-op when history is empty', () => {
    const game = makeState()
    expect(undo(game)).toBe(game)
  })
})

describe('auto finish', () => {
  it('plays out a position where every card is reachable', () => {
    const foundations = {
      spades: Array.from({ length: 11 }, (_, i) => card('spades', i + 1)),
      hearts: Array.from({ length: 13 }, (_, i) => card('hearts', i + 1)),
      diamonds: Array.from({ length: 13 }, (_, i) => card('diamonds', i + 1)),
      clubs: Array.from({ length: 13 }, (_, i) => card('clubs', i + 1))
    }
    const game = makeState({
      foundations,
      tableau: [
        { hidden: [], cards: [card('spades', 12)] },
        { hidden: [], cards: [card('spades', 13)] },
        ...Array.from({ length: 5 }, () => ({ hidden: [], cards: [] }))
      ]
    })
    expect(canAutoFinish(game)).toBe(true)
    const finished = autoFinish(game)
    expect(finished.won).toBe(true)
    expect(finished.foundations.spades).toHaveLength(13)
  })

  it('is unavailable while stock or hidden cards remain', () => {
    const game = newGame(3)
    expect(canAutoFinish(game)).toBe(false)
  })
})
