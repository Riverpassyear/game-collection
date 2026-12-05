import { makeDeck, shuffle, SUITS, type Card, type Suit } from '../shared/cards'

export type SpiderSuits = 1 | 2 | 4

export interface SpiderColumn {
  cards: Card[]
  down: number
}

export interface SpiderState {
  cols: SpiderColumn[]
  stock: Card[]
  done: number
  moves: number
  suits: SpiderSuits
  history: SpiderState[]
  won: boolean
}

const SIZES = [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]

export function newSpider(seed = Date.now(), suits: SpiderSuits = 1): SpiderState {
  const suitList: Suit[] = suits === 1 ? ['♠'] : suits === 2 ? ['♠', '♥'] : SUITS
  const copies = 8 / suits
  const deck = shuffle(makeDeck(copies, suitList), seed)
  const cols: SpiderColumn[] = []
  let cursor = 0
  for (const size of SIZES) {
    cols.push({ cards: deck.slice(cursor, cursor + size), down: size - 1 })
    cursor += size
  }
  return {
    cols,
    stock: deck.slice(cursor),
    done: 0,
    moves: 0,
    suits,
    history: [],
    won: false
  }
}

export function isRun(cards: Card[]): boolean {
  for (let i = 1; i < cards.length; i += 1) {
    if (cards[i].suit !== cards[i - 1].suit || cards[i].rank !== cards[i - 1].rank - 1) return false
  }
  return true
}

export function canPick(state: SpiderState, col: number, index: number): boolean {
  const column = state.cols[col]
  if (!column || index < column.down || index >= column.cards.length) return false
  return isRun(column.cards.slice(index))
}

export function pickableFrom(state: SpiderState, col: number, index: number): Card[] {
  return canPick(state, col, index) ? state.cols[col].cards.slice(index) : []
}

function clone(state: SpiderState): SpiderState {
  return {
    ...state,
    cols: state.cols.map((column) => ({ cards: column.cards.slice(), down: column.down })),
    stock: state.stock.slice(),
    history: state.history.slice()
  }
}

function settle(column: SpiderColumn): void {
  if (column.down > 0 && column.cards.length === column.down) column.down -= 1
}

function collect(state: SpiderState): void {
  for (const column of state.cols) {
    if (column.cards.length < 13) continue
    const tail = column.cards.slice(-13)
    if (tail[0].rank !== 13 || !isRun(tail)) continue
    column.cards.splice(-13)
    state.done += 1
    settle(column)
  }
  state.won = state.done === 8
}

export function move(state: SpiderState, from: number, index: number, to: number): SpiderState {
  if (state.won || from === to) return state
  const cards = pickableFrom(state, from, index)
  if (cards.length === 0) return state
  const target = state.cols[to]
  if (!target) return state
  const targetTop = target.cards[target.cards.length - 1]
  if (targetTop && targetTop.rank !== cards[0].rank + 1) return state

  const next = clone(state)
  next.history = [...state.history.slice(-39), snapshot(state)]
  next.cols[from].cards.splice(index)
  settle(next.cols[from])
  next.cols[to].cards.push(...cards)
  next.moves += 1
  collect(next)
  return next
}

export function dealStock(state: SpiderState): SpiderState {
  if (state.stock.length === 0 || state.won) return state
  if (state.cols.some((column) => column.cards.length === 0)) return state
  const next = clone(state)
  next.history = [...state.history.slice(-39), snapshot(state)]
  for (const column of next.cols) {
    const card = next.stock.shift()
    if (card) column.cards.push(card)
  }
  next.moves += 1
  collect(next)
  return next
}

export function undo(state: SpiderState): SpiderState {
  const previous = state.history[state.history.length - 1]
  if (!previous) return state
  return { ...snapshot(previous), history: state.history.slice(0, -1) }
}

function snapshot(state: SpiderState): SpiderState {
  return {
    cols: state.cols.map((column) => ({ cards: column.cards.slice(), down: column.down })),
    stock: state.stock.slice(),
    done: state.done,
    moves: state.moves,
    suits: state.suits,
    history: [],
    won: state.won
  }
}
