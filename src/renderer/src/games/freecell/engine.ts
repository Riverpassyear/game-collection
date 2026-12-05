import { isRed, makeDeck, shuffle, type Card, type Suit } from '../shared/cards'

export type FreeSource =
  | { kind: 'tableau'; col: number; index: number }
  | { kind: 'free'; index: number }
  | { kind: 'foundation'; suit: Suit }

export type FreeTarget =
  | { kind: 'tableau'; col: number }
  | { kind: 'free'; index: number }
  | { kind: 'foundation'; suit: Suit }

export interface FreeState {
  tableau: Card[][]
  free: (Card | null)[]
  foundation: Record<Suit, Card[]>
  moves: number
  history: FreeState[]
  won: boolean
}

export const emptyFoundation = (): Record<Suit, Card[]> => ({ '♠': [], '♥': [], '♦': [], '♣': [] })

export function newFree(seed = Date.now()): FreeState {
  const deck = shuffle(makeDeck(1), seed)
  const tableau: Card[][] = []
  let cursor = 0
  for (let col = 0; col < 8; col += 1) {
    const size = col < 4 ? 7 : 6
    tableau.push(deck.slice(cursor, cursor + size))
    cursor += size
  }
  return {
    tableau,
    free: [null, null, null, null],
    foundation: emptyFoundation(),
    moves: 0,
    history: [],
    won: false
  }
}

export const top = (cards: Card[]): Card | undefined => cards[cards.length - 1]

export function canStack(card: Card, on: Card | undefined): boolean {
  return Boolean(on) && card.rank === (on as Card).rank - 1 && isRed(card.suit) !== isRed((on as Card).suit)
}

export function isRun(cards: Card[]): boolean {
  if (cards.length === 0) return false
  for (let i = 1; i < cards.length; i += 1) {
    if (!canStack(cards[i], cards[i - 1])) return false
  }
  return true
}

export function foundationRank(state: FreeState, suit: Suit): number {
  return state.foundation[suit].length
}

function snapshot(state: FreeState): FreeState {
  return {
    tableau: state.tableau.map((col) => col.slice()),
    free: state.free.slice(),
    foundation: {
      '♠': state.foundation['♠'].slice(),
      '♥': state.foundation['♥'].slice(),
      '♦': state.foundation['♦'].slice(),
      '♣': state.foundation['♣'].slice()
    },
    moves: state.moves,
    history: [],
    won: state.won
  }
}

function pick(state: FreeState, source: FreeSource): Card[] | null {
  if (source.kind === 'tableau') {
    const col = state.tableau[source.col]
    if (!col || source.index < 0 || source.index >= col.length) return null
    const cards = col.slice(source.index)
    return isRun(cards) ? cards : null
  }
  if (source.kind === 'free') {
    const card = state.free[source.index]
    return card ? [card] : null
  }
  const cards = state.foundation[source.suit]
  const card = top(cards)
  return card ? [card] : null
}

function removeFrom(source: FreeSource, state: FreeState): void {
  if (source.kind === 'tableau') state.tableau[source.col].splice(source.index)
  else if (source.kind === 'free') state.free[source.index] = null
  else state.foundation[source.suit].pop()
}

export function capacity(state: FreeState, source: FreeSource, target?: FreeTarget): number {
  const free = state.free.filter((card) => card === null).length
  let empty = state.tableau.filter((col) => col.length === 0).length
  if (source.kind === 'tableau' && state.tableau[source.col].length === 1) empty -= 1
  if (target?.kind === 'tableau' && state.tableau[target.col].length === 0) empty -= 1
  return (free + 1) * 2 ** Math.max(0, empty)
}

export function canSendToFoundation(state: FreeState, card: Card): boolean {
  return card.rank === foundationRank(state, card.suit) + 1
}

export function move(state: FreeState, source: FreeSource, target: FreeTarget): FreeState {
  if (state.won) return state
  const cards = pick(state, source)
  if (!cards) return state
  if (source.kind === target.kind) {
    if (source.kind === 'tableau' && target.kind === 'tableau' && source.col === target.col) return state
    if (source.kind === 'free' && target.kind === 'free' && source.index === target.index) return state
    if (source.kind === 'foundation' && target.kind === 'foundation' && source.suit === target.suit) return state
  }
  if (target.kind === 'foundation') {
    if (cards.length !== 1) return state
    if (cards[0].suit !== target.suit) return state
    if (!canSendToFoundation(state, cards[0])) return state
  } else if (target.kind === 'free') {
    if (cards.length !== 1 || state.free[target.index] !== null) return state
  } else {
    const col = state.tableau[target.col]
    if (!col) return state
    if (col.length > 0 && !canStack(cards[0], top(col))) return state
    if (cards.length > capacity(state, source, target)) return state
  }

  const next = snapshot(state)
  removeFrom(source, next)
  if (target.kind === 'foundation') next.foundation[target.suit].push(cards[0])
  else if (target.kind === 'free') next.free[target.index] = cards[0]
  else next.tableau[target.col].push(...cards)
  next.moves = state.moves + 1
  next.history = [...state.history.slice(-39), snapshot(state)]
  next.won = Object.values(next.foundation).reduce((sum, cards) => sum + cards.length, 0) === 52
  return next
}

export function sendToFoundation(state: FreeState, source: FreeSource): FreeState {
  const cards = pick(state, source)
  if (!cards || cards.length !== 1) return state
  return move(state, source, { kind: 'foundation', suit: cards[0].suit })
}

/** Sends every exposed card that fits, then returns the settled state. */
export function autoFinish(state: FreeState): FreeState {
  let next = state
  let changed = true
  while (changed && !next.won) {
    changed = false
    const sources: FreeSource[] = []
    next.free.forEach((card, index) => {
      if (card) sources.push({ kind: 'free', index })
    })
    next.tableau.forEach((col, index) => {
      if (col.length > 0) sources.push({ kind: 'tableau', col: index, index: col.length - 1 })
    })
    for (const source of sources) {
      const cards = pick(next, source)
      if (cards && cards.length === 1 && canSendToFoundation(next, cards[0])) {
        next = sendToFoundation(next, source)
        changed = true
        break
      }
    }
  }
  return next
}

export function undo(state: FreeState): FreeState {
  const previous = state.history[state.history.length - 1]
  if (!previous) return state
  return { ...snapshot(previous), history: state.history.slice(0, -1) }
}
