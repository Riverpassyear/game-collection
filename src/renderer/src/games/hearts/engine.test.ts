import { describe, expect, it } from 'vitest'
import { cardPoints, makeDeck, type Card } from '../shared/cards'
import {
  PLAYER_NAMES,
  ackTrick,
  aiPass,
  aiPlay,
  finishRound,
  legalCards,
  newGame,
  nextRound,
  passCards,
  playCard,
  power,
  sortHand,
  trickWinner,
  type HeartsState
} from './engine'

const card = (suit: Card['suit'], rank: number, id = `${suit}${rank}`): Card => ({ id, suit, rank })

function playableState(hand: Card[], trick: { player: number; card: Card }[], tricks = 0): HeartsState {
  return {
    players: [
      { hand, score: 0, taken: [] },
      { hand: [], score: 0, taken: [] },
      { hand: [], score: 0, taken: [] },
      { hand: [], score: 0, taken: [] }
    ],
    phase: 'play',
    passDir: 1,
    turn: 0,
    leader: 0,
    trick,
    broken: false,
    tricks,
    round: 1,
    message: '',
    selected: [],
    lastTrick: null,
    lastWinner: null,
    history: []
  }
}

describe('hearts engine', () => {
  it('deals 13 cards to each player', () => {
    const state = newGame(5)
    expect(state.phase).toBe('pass')
    expect(state.passDir).toBe(1)
    for (const player of state.players) expect(player.hand).toHaveLength(13)
    const ids = new Set(state.players.flatMap((player) => player.hand.map((item) => item.id)))
    expect(ids.size).toBe(52)
  })

  it('passes three cards to the left and starts with the two of clubs', () => {
    const state = newGame(7)
    const picks = state.players[0].hand.slice(0, 3).map((item) => item.id)
    const next = passCards(state, 0, picks)
    expect(next.phase).toBe('play')
    expect(next.players.every((player) => player.hand.length === 13)).toBe(true)
    expect(next.players[1].hand.some((item) => picks.includes(item.id))).toBe(true)
    const leader = next.players.findIndex((player) =>
      player.hand.some((item) => item.suit === '♣' && item.rank === 2)
    )
    expect(next.turn).toBe(leader)
    expect(legalCards(next, leader).map((item) => item.id)).toEqual([`♣2-0`])
  })

  it('forces the player to follow the led suit', () => {
    const state = playableState(
      [card('♠', 5), card('♣', 9), card('♣', 13)],
      [{ player: 3, card: card('♣', 2) }]
    )
    expect(legalCards(state, 0).map((item) => item.rank).sort((a, b) => a - b)).toEqual([9, 13])
  })

  it('keeps point cards off the first trick when possible', () => {
    const state = playableState(
      [card('♠', 5), card('♥', 6), card('♠', 12)],
      [{ player: 3, card: card('♣', 2) }]
    )
    expect(legalCards(state, 0).map((item) => item.suit)).toEqual(['♠'])
  })

  it('cannot lead hearts before they are broken', () => {
    const state = playableState([card('♥', 4), card('♠', 9)], [], 1)
    expect(legalCards(state, 0).map((item) => item.suit)).toEqual(['♠'])
    const broken = { ...state, broken: true }
    expect(legalCards(broken, 0)).toHaveLength(2)
  })

  it('awards the trick to the highest card of the led suit', () => {
    const trick = [
      { player: 0, card: card('♣', 2) },
      { player: 1, card: card('♣', 10) },
      { player: 2, card: card('♥', 1) },
      { player: 3, card: card('♣', 5) }
    ]
    expect(trickWinner(trick)).toBe(1)
  })

  it('ignores off-suit cards even when one is an ace', () => {
    const trick = [
      { player: 0, card: card('♠', 9) },
      { player: 1, card: card('♠', 7) },
      { player: 2, card: card('♦', 1) },
      { player: 3, card: card('♠', 6) }
    ]
    expect(trickWinner(trick)).toBe(0)
  })

  it('awards the nine over seven and six when all follow the led suit', () => {
    const trick = [
      { player: 0, card: card('♠', 9) },
      { player: 1, card: card('♠', 7) },
      { player: 2, card: card('♠', 6) },
      { player: 3, card: card('♦', 11) }
    ]
    expect(trickWinner(trick)).toBe(0)
  })

  it('keeps the king above the nine in the same suit', () => {
    const trick = [
      { player: 0, card: card('♥', 13) },
      { player: 1, card: card('♥', 9) },
      { player: 2, card: card('♥', 4) },
      { player: 3, card: card('♥', 2) }
    ]
    expect(trickWinner(trick)).toBe(0)
  })

  it('plays a full trick and collects the cards', () => {
    const state = playableState(
      [card('♣', 2), card('♠', 4)],
      [],
      0
    )
    const one = playCard(state, 0, '♣2')
    expect(one.turn).toBe(1)
    expect(one.players[0].hand).toHaveLength(1)
  })

  it('scores a shoot the moon hand', () => {
    const state = playableState([], [], 12)
    state.players[0].taken = makeDeck(1).filter((item) => cardPoints(item) > 0)
    state.players[0].score = 10
    const next = finishRound(state)
    expect(next.players[0].score).toBe(10)
    expect(next.players.slice(1).every((player) => player.score === 26)).toBe(true)
    expect(next.phase).toBe('roundEnd')
    expect(PLAYER_NAMES[0]).toBe('你')
  })

  it('ends the game when a player reaches 100', () => {
    const state = playableState([], [], 12)
    state.players[0].score = 96
    state.players[0].taken = [card('♥', 5), card('♥', 6), card('♥', 7), card('♥', 8)]
    const next = finishRound(state)
    expect(next.phase).toBe('gameEnd')
  })
})

describe('hand order', () => {
  it('sorts diamonds, clubs, spades, hearts from left to right', () => {
    const hand = [
      card('♥', 2),
      card('♠', 5),
      card('♦', 9),
      card('♣', 3),
      card('♥', 10),
      card('♦', 4)
    ]
    expect(sortHand(hand).map((item) => `${item.suit}${item.rank}`)).toEqual([
      '♦4',
      '♦9',
      '♣3',
      '♠5',
      '♥2',
      '♥10'
    ])
  })

  it('keeps the ace on the right edge of its suit', () => {
    const hand = [card('♥', 1), card('♥', 10), card('♥', 2), card('♦', 1), card('♦', 13)]
    expect(sortHand(hand).map((item) => `${item.suit}${item.rank}`)).toEqual([
      '♦13',
      '♦1',
      '♥2',
      '♥10',
      '♥1'
    ])
  })
})

describe('hearts rules', () => {
  it('always awards a trick to the highest card of the led suit', () => {
    for (let seed = 1; seed <= 120; seed += 1) {
      let state = newGame(seed)
      if (state.phase === 'pass') {
        state = passCards(state, 0, aiPass(state.players[0].hand).map((item) => item.id))
      }
      let guard = 0
      while (state.phase === 'play' && guard < 200) {
        guard += 1
        if (state.lastTrick) {
          const lead = state.lastTrick[0].card.suit
          const best = state.lastTrick
            .filter((item) => item.card.suit === lead)
            .sort((a, b) => power(b.card) - power(a.card))[0]
          expect(state.lastWinner).toBe(best.player)
          state = ackTrick(state)
          continue
        }
        const card = state.turn === 0 ? legalCards(state, 0)[0] : aiPlay(state, state.turn)
        if (!card) break
        state = playCard(state, state.turn, card.id)
      }
      expect(guard).toBeLessThan(200)
    }
  })

  it('treats ace as the highest card and two as the lowest', () => {
    const trick = [
      { player: 0, card: card('♣', 13) },
      { player: 1, card: card('♣', 1) },
      { player: 2, card: card('♣', 2) },
      { player: 3, card: card('♣', 10) }
    ]
    expect(trickWinner(trick)).toBe(1)
  })

  it('keeps the finished trick for the collect animation', () => {
    const state = playableState(
      [card('♠', 12)],
      [
        { player: 1, card: card('♠', 5) },
        { player: 2, card: card('♠', 9) },
        { player: 3, card: card('♠', 3) }
      ]
    )
    state.players[1].taken = []
    const next = playCard(state, 0, '♠12')
    expect(next.lastTrick).toHaveLength(4)
    expect(next.lastWinner).toBe(0)
    expect(next.turn).toBe(0)
    expect(next.leader).toBe(0)
    expect(next.players[0].taken.reduce((sum, item) => sum + cardPoints(item), 0)).toBe(13)
    expect(next.trick).toHaveLength(0)
  })

  it('hands the next lead to the west seat when west wins the trick', () => {
    const state = playableState(
      [card('♠', 2)],
      [
        { player: 1, card: card('♠', 13) },
        { player: 2, card: card('♠', 4) },
        { player: 3, card: card('♠', 3) }
      ]
    )
    const next = playCard(state, 0, '♠2')
    expect(next.lastWinner).toBe(1)
    expect(next.turn).toBe(1)
    expect(next.leader).toBe(1)
  })

  it('keeps one score row per round for the settlement table', () => {
    let state = newGame(11)
    state = passCards(state, 0, state.players[0].hand.slice(0, 3).map((item) => item.id))
    for (let step = 0; step < 52; step += 1) {
      const card = aiPlay(state, state.turn)
      expect(card).not.toBeNull()
      state = playCard(state, state.turn, card!.id)
      if (state.lastTrick) state = ackTrick(state)
    }
    expect(state.history).toHaveLength(1)
    expect(state.history[0]).toHaveLength(4)
    expect(state.history[0].reduce((sum, value) => sum + value, 0)).toBe(26)
    const before = state.history
    if (state.phase === 'roundEnd') {
      const next = nextRound(state, 12)
      expect(next.history).toEqual(before)
    }
  })
})

