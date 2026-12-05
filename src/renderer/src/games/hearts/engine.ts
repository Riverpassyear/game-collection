import { cardPoints, makeDeck, shuffle, type Card, type Suit } from '../shared/cards'

export type HPhase = 'pass' | 'play' | 'roundEnd' | 'gameEnd'

export interface HTrickCard {
  player: number
  card: Card
}

export interface HPlayer {
  hand: Card[]
  score: number
  taken: Card[]
}

export interface HeartsState {
  players: HPlayer[]
  phase: HPhase
  passDir: 0 | 1 | 2 | 3
  turn: number
  leader: number
  trick: HTrickCard[]
  broken: boolean
  tricks: number
  round: number
  message: string
  selected: string[]
  lastTrick: HTrickCard[] | null
  lastWinner: number | null
  history: number[][]
}

export const PLAYER_NAMES = ['你', '小西', '小北', '小东']

const pointsOf = (cards: Card[]): number => cards.reduce((sum, card) => sum + cardPoints(card), 0)

// Win7 习惯：方块、梅花、黑桃、红桃 从左到右。
const SUIT_ORDER: Record<Suit, number> = { '♦': 0, '♣': 1, '♠': 2, '♥': 3 }

export function sortHand(hand: Card[]): Card[] {
  return hand.sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || power(a) - power(b))
}

function deal(round: number, scores: number[], seed: number, history: number[][] = []): HeartsState {
  const cards = shuffle(makeDeck(1), seed + round * 7919)
  const players: HPlayer[] = Array.from({ length: 4 }, (_, index) => ({
    hand: cards.slice(index * 13, index * 13 + 13),
    score: scores[index] ?? 0,
    taken: []
  }))
  players.forEach((player) => sortHand(player.hand))
  const dir = (round % 4) as 0 | 1 | 2 | 3
  const state: HeartsState = {
    players,
    phase: dir === 0 ? 'play' : 'pass',
    passDir: dir,
    turn: -1,
    leader: -1,
    trick: [],
    broken: false,
    tricks: 0,
    round,
    message: dir === 0 ? '本局不传牌，持有梅花 2 的玩家先出' : '选择 3 张牌传给对家',
    selected: [],
    lastTrick: null,
    lastWinner: null,
    history: history.map((row) => row.slice())
  }
  if (dir === 0) beginPlay(state)
  return state
}

export function newGame(seed = Date.now()): HeartsState {
  return deal(1, [0, 0, 0, 0], seed, [])
}

function beginPlay(state: HeartsState): void {
  const leader = state.players.findIndex((player) => player.hand.some((card) => card.suit === '♣' && card.rank === 2))
  state.phase = 'play'
  state.leader = leader
  state.turn = leader
  state.message = `${PLAYER_NAMES[leader]}先出梅花 2`
}

function clone(state: HeartsState): HeartsState {
  return {
    ...state,
    players: state.players.map((player) => ({
      hand: player.hand.slice(),
      score: player.score,
      taken: player.taken.slice()
    })),
    trick: state.trick.slice(),
    selected: state.selected.slice(),
    lastTrick: state.lastTrick ? state.lastTrick.slice() : null,
    history: state.history.map((row) => row.slice())
  }
}

/** Danger score used by the AI when passing; higher cards leave the hand first. */
function danger(card: Card): number {
  if (card.suit === '♠' && card.rank === 12) return 100
  if (card.suit === '♥') return 40 + power(card) * 3
  if (card.suit === '♠') return 10 + power(card) * 2
  return power(card) * 0.4
}

export function aiPass(hand: Card[]): Card[] {
  return hand.slice().sort((a, b) => danger(b) - danger(a)).slice(0, 3)
}

export function passCards(state: HeartsState, player: number, ids: string[]): HeartsState {
  if (state.phase !== 'pass' || player !== 0 || ids.length !== 3) return state
  const unique = new Set(ids)
  if (unique.size !== 3) return state
  const hand = state.players[player].hand
  if (!ids.every((id) => hand.some((card) => card.id === id))) return state
  const next = clone(state)
  const outgoing: Card[][] = next.players.map((item, index) =>
    index === 0 ? item.hand.filter((card) => unique.has(card.id)) : aiPass(item.hand)
  )
  const dir = next.passDir as 1 | 2 | 3
  const receive = ({ 1: -1, 2: 1, 3: 2 } as const)[dir]
  next.players.forEach((item, index) => {
    item.hand = item.hand.filter((card) => !outgoing[index].some((pick) => pick.id === card.id))
  })
  next.players.forEach((item, index) => {
    item.hand.push(...outgoing[(index + receive + 4) % 4])
    sortHand(item.hand)
  })
  next.selected = []
  beginPlay(next)
  next.message = ['不传牌', '向左传牌完成', '向右传牌完成', '向对家传牌完成'][dir]
  return next
}

export function legalCards(state: HeartsState, player: number): Card[] {
  if (state.phase !== 'play' || state.turn !== player) return []
  const hand = state.players[player].hand
  if (state.trick.length === 0) {
    if (state.tricks === 0) {
      return hand.filter((card) => card.suit === '♣' && card.rank === 2)
    }
    if (!state.broken) {
      const safe = hand.filter((card) => card.suit !== '♥')
      if (safe.length > 0) return safe
    }
    return hand.slice()
  }
  const lead = state.trick[0].card.suit
  const follow = hand.filter((card) => card.suit === lead)
  let cards = follow.length > 0 ? follow : hand.slice()
  if (state.tricks === 0) {
    const safe = cards.filter((card) => !(card.suit === '♥' || (card.suit === '♠' && card.rank === 12)))
    if (safe.length > 0) cards = safe
  }
  return cards
}

export function trickWinner(trick: HTrickCard[]): number {
  const lead: Suit = trick[0].card.suit
  let best = trick[0]
  let bestPower = -1
  for (const item of trick) {
    if (item.card.suit !== lead) continue
    const value = power(item.card)
    if (value > bestPower) {
      bestPower = value
      best = item
    }
  }
  return best.player
}

/** 红心的 A 比 K 大，2 最小。 */
export function power(card: Card): number {
  return card.rank === 1 ? 14 : card.rank
}

export function ackTrick(state: HeartsState): HeartsState {
  if (!state.lastTrick) return state
  return { ...state, lastTrick: null, lastWinner: null }
}

export function roundPoints(taken: Card[]): number {
  return pointsOf(taken)
}

export function finishRound(state: HeartsState): HeartsState {
  const next = clone(state)
  const points = next.players.map((player) => roundPoints(player.taken))
  const shooter = points.findIndex((value) => value === 26)
  const gained = points.map((value, index) => (shooter >= 0 ? (index === shooter ? 0 : 26) : value))
  next.players.forEach((player, index) => {
    player.score += gained[index]
  })
  next.history.push(gained)
  next.phase = next.players.some((player) => player.score >= 100) ? 'gameEnd' : 'roundEnd'
  next.message =
    shooter >= 0
      ? `${PLAYER_NAMES[shooter]}打出全收，其余玩家各加 26 分`
      : '本局结算完成'
  return next
}

export function playCard(state: HeartsState, player: number, cardId: string): HeartsState {
  const legal = legalCards(state, player)
  if (!legal.some((card) => card.id === cardId)) return state
  const next = clone(state)
  const hand = next.players[player].hand
  const index = hand.findIndex((card) => card.id === cardId)
  const [card] = hand.splice(index, 1)
  next.trick.push({ player, card })
  if (card.suit === '♥') next.broken = true
  if (next.trick.length < 4) {
    next.turn = (player + 1) % 4
    next.message = `${PLAYER_NAMES[player]}出了 ${card.suit}${card.rank}`
    return next
  }
  const winner = trickWinner(next.trick)
  const won = next.trick.map((item) => item.card)
  next.players[winner].taken.push(...won)
  next.broken = next.broken || won.some((item) => item.suit === '♥')
  next.lastTrick = next.trick
  next.lastWinner = winner
  next.trick = []
  next.tricks += 1
  next.leader = winner
  next.turn = winner
  next.message =
    winner === 0 ? '你赢下这一墩' : `${PLAYER_NAMES[winner]}赢下这一墩`
  if (next.tricks === 13) return finishRound(next)
  return next
}

export function nextRound(state: HeartsState, seed = Date.now()): HeartsState {
  if (state.phase !== 'roundEnd') return state
  return deal(
    state.round + 1,
    state.players.map((player) => player.score),
    seed,
    state.history
  )
}

export function aiPlay(state: HeartsState, player: number): Card | null {
  const legal = legalCards(state, player)
  if (legal.length === 0) return null
  if (state.trick.length === 0) {
    if (state.tricks === 0) return legal[0]
    const safe = legal.filter((card) => card.suit !== '♥')
    const pool = safe.length > 0 ? safe : legal
    return pool.slice().sort((a, b) => power(a) - power(b))[0]
  }
  const lead = state.trick[0].card.suit
  const trickPoints = state.trick.reduce((sum, item) => sum + cardPoints(item.card), 0)
  let best = legal[0]
  let bestScore = Infinity
  for (const card of legal) {
    const hypothetical = [...state.trick, { player, card }]
    const winner = trickWinner(hypothetical)
    const risk = winner === player ? trickPoints + cardPoints(card) : 0
    const bonus = card.suit === lead ? 0 : 0.5
    const score = risk * 20 + power(card) * 0.2 + bonus
    if (score < bestScore) {
      bestScore = score
      best = card
    }
  }
  return best
}
