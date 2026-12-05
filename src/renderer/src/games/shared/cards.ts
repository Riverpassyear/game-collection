export type Suit = '♠' | '♥' | '♦' | '♣'

export interface Card {
  id: string
  suit: Suit
  rank: number
}

export const SUITS: Suit[] = ['♠', '♥', '♦', '♣']
export const RANKS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] as const

export const isRed = (suit: Suit): boolean => suit === '♥' || suit === '♦'

export function rankLabel(rank: number): string {
  if (rank === 1) return 'A'
  if (rank === 11) return 'J'
  if (rank === 12) return 'Q'
  if (rank === 13) return 'K'
  return String(rank)
}

/** Builds a shoe. `copies` is how many full 52-card decks to use. */
export function makeDeck(copies = 1, suits: Suit[] = SUITS): Card[] {
  const cards: Card[] = []
  for (let copy = 0; copy < copies; copy += 1) {
    for (const suit of suits) {
      for (const rank of RANKS) cards.push({ id: `${suit}${rank}-${copy}`, suit, rank })
    }
  }
  return cards
}

/** Small deterministic PRNG so deals can be unit-tested. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: T[], seed = Date.now()): T[] {
  const random = seededRandom(seed)
  const next = items.slice()
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

export function cardPoints(card: Card): number {
  if (card.suit === '♥') return 1
  if (card.suit === '♠' && card.rank === 12) return 13
  return 0
}
