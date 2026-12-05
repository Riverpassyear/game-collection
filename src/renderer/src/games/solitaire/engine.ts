/**
 * Klondike solitaire rules. Pure functions only — the UI owns rendering and
 * timers, which keeps every rule unit-testable in Node.
 */

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const
export type Suit = (typeof SUITS)[number]
export type CardColor = 'black' | 'red'

export interface Card {
  /** Stable identity, e.g. "hearts-12". */
  id: string
  suit: Suit
  /** 1 = Ace … 13 = King. */
  rank: number
}

export interface TableauPile {
  /** Face-down cards at the bottom, in dealing order. */
  hidden: Card[]
  /** Face-up cards, bottom → top. The last item is the top card. */
  cards: Card[]
}

export interface GameSnapshot {
  stock: Card[]
  waste: Card[]
  foundations: Record<Suit, Card[]>
  tableau: TableauPile[]
  score: number
  moves: number
}

export interface GameState extends GameSnapshot {
  drawCount: 1 | 3
  history: GameSnapshot[]
  won: boolean
}

export type Move =
  | { type: 'draw' }
  | { type: 'waste-to-tableau'; pile: number }
  | { type: 'waste-to-foundation'; suit: Suit }
  | { type: 'tableau-to-tableau'; from: number; index: number; to: number }
  | { type: 'tableau-to-foundation'; from: number }
  | { type: 'foundation-to-tableau'; suit: Suit; to: number }
  | { type: 'undo' }

const MAX_HISTORY = 120

export function cardColor(card: Card): CardColor {
  return card.suit === 'hearts' || card.suit === 'diamonds' ? 'red' : 'black'
}

export function suitSymbol(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return '♠'
    case 'hearts':
      return '♥'
    case 'diamonds':
      return '♦'
    default:
      return '♣'
  }
}

export function rankLabel(rank: number): string {
  if (rank === 1) return 'A'
  if (rank === 11) return 'J'
  if (rank === 12) return 'Q'
  if (rank === 13) return 'K'
  return String(rank)
}

export function createDeck(): Card[] {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}-${rank}`, suit, rank })
    }
  }
  return deck
}

export function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: T[], rng: () => number): T[] {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = copy[i]
    copy[i] = copy[j]
    copy[j] = tmp
  }
  return copy
}

export function emptyFoundations(): Record<Suit, Card[]> {
  return { spades: [], hearts: [], diamonds: [], clubs: [] }
}

export function newGame(seed = Date.now(), drawCount: 1 | 3 = 1): GameState {
  const deck = shuffle(createDeck(), createRng(seed))
  const tableau: TableauPile[] = Array.from({ length: 7 }, () => ({ hidden: [], cards: [] }))
  let index = 0
  for (let column = 0; column < 7; column++) {
    for (let row = 0; row <= column; row++) {
      const card = deck[index++]
      if (row < column) tableau[column].hidden.push(card)
      else tableau[column].cards.push(card)
    }
  }
  return {
    stock: deck.slice(index),
    waste: [],
    foundations: emptyFoundations(),
    tableau,
    score: 0,
    moves: 0,
    drawCount,
    history: [],
    won: false
  }
}

export function topCard(cards: Card[]): Card | undefined {
  return cards[cards.length - 1]
}

function cloneSnapshot(state: GameSnapshot): GameSnapshot {
  return {
    stock: state.stock.slice(),
    waste: state.waste.slice(),
    foundations: {
      spades: state.foundations.spades.slice(),
      hearts: state.foundations.hearts.slice(),
      diamonds: state.foundations.diamonds.slice(),
      clubs: state.foundations.clubs.slice()
    },
    tableau: state.tableau.map((pile) => ({
      hidden: pile.hidden.slice(),
      cards: pile.cards.slice()
    })),
    score: state.score,
    moves: state.moves
  }
}

function snapshotOf(state: GameSnapshot): GameSnapshot {
  return cloneSnapshot(state)
}

function isWon(snapshot: GameSnapshot): boolean {
  return SUITS.every((suit) => snapshot.foundations[suit].length === 13)
}

function commit(state: GameState, draft: GameSnapshot): GameState {
  const history = [...state.history, snapshotOf(state)]
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY)
  return {
    ...draft,
    drawCount: state.drawCount,
    history,
    won: isWon(draft)
  }
}

/** Can `card` be placed on top of `onto`? No `onto` means an empty tableau slot. */
export function canStack(card: Card, onto: Card | undefined): boolean {
  if (!onto) return card.rank === 13
  return onto.rank === card.rank + 1 && cardColor(onto) !== cardColor(card)
}

export function canPlaceOnFoundation(card: Card, foundation: Card[]): boolean {
  return card.rank === foundation.length + 1
}

function revealTop(pile: TableauPile): boolean {
  if (pile.cards.length === 0 && pile.hidden.length > 0) {
    pile.cards.push(pile.hidden.pop() as Card)
    return true
  }
  return false
}

function draw(state: GameState): GameState {
  const draft = cloneSnapshot(state)
  if (draft.stock.length === 0) {
    if (draft.waste.length === 0) return state
    draft.stock = draft.waste.slice().reverse()
    draft.waste = []
    draft.score = Math.max(0, draft.score - 20)
    draft.moves += 1
    return commit(state, draft)
  }
  for (let i = 0; i < state.drawCount && draft.stock.length > 0; i++) {
    draft.waste.push(draft.stock.pop() as Card)
  }
  draft.moves += 1
  return commit(state, draft)
}

export function applyMove(state: GameState, move: Move): GameState {
  if (state.won && move.type !== 'undo') return state
  switch (move.type) {
    case 'draw':
      return draw(state)

    case 'waste-to-tableau': {
      const card = topCard(state.waste)
      const pile = state.tableau[move.pile]
      if (!card || !pile || !canStack(card, topCard(pile.cards))) return state
      const draft = cloneSnapshot(state)
      draft.waste.pop()
      draft.tableau[move.pile].cards.push(card)
      draft.score += 5
      draft.moves += 1
      return commit(state, draft)
    }

    case 'waste-to-foundation': {
      const card = topCard(state.waste)
      const foundation = state.foundations[move.suit]
      if (!card || card.suit !== move.suit || !canPlaceOnFoundation(card, foundation)) {
        return state
      }
      const draft = cloneSnapshot(state)
      draft.waste.pop()
      draft.foundations[move.suit].push(card)
      draft.score += 10
      draft.moves += 1
      return commit(state, draft)
    }

    case 'tableau-to-tableau': {
      const fromPile = state.tableau[move.from]
      const toPile = state.tableau[move.to]
      if (!fromPile || !toPile || move.from === move.to) return state
      if (move.index < 0 || move.index >= fromPile.cards.length) return state
      const moving = fromPile.cards.slice(move.index)
      const bottom = moving[0]
      if (!canStack(bottom, topCard(toPile.cards))) return state
      const draft = cloneSnapshot(state)
      draft.tableau[move.from].cards = draft.tableau[move.from].cards.slice(0, move.index)
      draft.tableau[move.to].cards.push(...moving)
      if (revealTop(draft.tableau[move.from])) draft.score += 5
      draft.moves += 1
      return commit(state, draft)
    }

    case 'tableau-to-foundation': {
      const pile = state.tableau[move.from]
      const card = pile ? topCard(pile.cards) : undefined
      if (!pile || !card) return state
      const foundation = state.foundations[card.suit]
      if (!canPlaceOnFoundation(card, foundation)) return state
      const draft = cloneSnapshot(state)
      draft.tableau[move.from].cards.pop()
      draft.foundations[card.suit].push(card)
      draft.score += 10
      if (revealTop(draft.tableau[move.from])) draft.score += 5
      draft.moves += 1
      return commit(state, draft)
    }

    case 'foundation-to-tableau': {
      const card = topCard(state.foundations[move.suit])
      const pile = state.tableau[move.to]
      if (!card || !pile || !canStack(card, topCard(pile.cards))) return state
      const draft = cloneSnapshot(state)
      draft.foundations[move.suit].pop()
      draft.tableau[move.to].cards.push(card)
      draft.score = Math.max(0, draft.score - 15)
      draft.moves += 1
      return commit(state, draft)
    }

    case 'undo':
      return undo(state)
  }
}

export function undo(state: GameState): GameState {
  const prev = state.history[state.history.length - 1]
  if (!prev) return state
  return {
    ...cloneSnapshot(prev),
    drawCount: state.drawCount,
    history: state.history.slice(0, -1),
    won: isWon(prev)
  }
}

/** Auto-play is offered once every remaining card is reachable. */
export function canAutoFinish(state: GameState): boolean {
  if (state.won) return false
  if (state.stock.length > 0 || state.waste.length > 0) return false
  return state.tableau.every((pile) => pile.hidden.length === 0)
}

/** Move every available card up to the foundations; returns the same state if nothing moved. */
export function autoFinish(state: GameState): GameState {
  if (!canAutoFinish(state)) return state
  let current = state
  for (let guard = 0; guard < 60; guard++) {
    let progressed = false
    for (let pileIndex = 0; pileIndex < current.tableau.length; pileIndex++) {
      const pile = current.tableau[pileIndex]
      const card = topCard(pile.cards)
      if (!card) continue
      if (!canPlaceOnFoundation(card, current.foundations[card.suit])) continue
      const next = applyMove(current, { type: 'tableau-to-foundation', from: pileIndex })
      if (next === current) continue
      current = next
      progressed = true
    }
    if (!progressed) break
    if (current.won) break
  }
  return current
}
