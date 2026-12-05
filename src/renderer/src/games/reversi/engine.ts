export type Disc = 0 | 1 | 2

export const BLACK: Disc = 1
export const WHITE: Disc = 2

export interface RevState {
  board: Disc[]
  turn: Disc
  over: boolean
  last: number | null
  passed: boolean
}

const DIRS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1]
]

const WEIGHTS = [
  120, -24, 18, 8, 8, 18, -24, 120,
  -24, -48, -6, -6, -6, -6, -48, -24,
  18, -6, 12, 4, 4, 12, -6, 18,
  8, -6, 4, 2, 2, 4, -6, 8,
  8, -6, 4, 2, 2, 4, -6, 8,
  18, -6, 12, 4, 4, 12, -6, 18,
  -24, -48, -6, -6, -6, -6, -48, -24,
  120, -24, 18, 8, 8, 18, -24, 120
]

export function initial(): RevState {
  const board: Disc[] = Array.from({ length: 64 }, () => 0 as Disc)
  board[27] = WHITE
  board[28] = BLACK
  board[35] = BLACK
  board[36] = WHITE
  return { board, turn: BLACK, over: false, last: null, passed: false }
}

const other = (disc: Disc): Disc => (disc === BLACK ? WHITE : BLACK)

export function flips(board: Disc[], index: number, who: Disc): number[] {
  if (board[index] !== 0) return []
  const row = Math.floor(index / 8)
  const col = index % 8
  const result: number[] = []
  for (const [dr, dc] of DIRS) {
    const line: number[] = []
    let r = row + dr
    let c = col + dc
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const at = board[r * 8 + c]
      if (at === who) {
        if (line.length > 0) result.push(...line)
        break
      }
      if (at === 0) break
      line.push(r * 8 + c)
      r += dr
      c += dc
    }
  }
  return result
}

export function legalMoves(board: Disc[], who: Disc): number[] {
  const moves: number[] = []
  for (let i = 0; i < 64; i += 1) if (board[i] === 0 && flips(board, i, who).length > 0) moves.push(i)
  return moves
}

export function place(state: RevState, index: number): RevState {
  if (state.over) return state
  const flipped = flips(state.board, index, state.turn)
  if (flipped.length === 0) return state
  const board = state.board.slice()
  board[index] = state.turn
  for (const at of flipped) board[at] = state.turn
  let turn = other(state.turn)
  let passed = false
  if (legalMoves(board, turn).length === 0) {
    if (legalMoves(board, state.turn).length === 0) {
      return { board, turn, over: true, last: index, passed: false }
    }
    turn = state.turn
    passed = true
  }
  return { board, turn, over: false, last: index, passed }
}

export function counts(board: Disc[]): { black: number; white: number } {
  let black = 0
  let white = 0
  for (const disc of board) {
    if (disc === BLACK) black += 1
    else if (disc === WHITE) white += 1
  }
  return { black, white }
}

function evaluate(state: RevState): number {
  const me = state.turn
  let score = 0
  for (let i = 0; i < 64; i += 1) {
    if (state.board[i] === me) score += WEIGHTS[i]
    else if (state.board[i] === other(me)) score -= WEIGHTS[i]
  }
  const mobility = legalMoves(state.board, me).length - legalMoves(state.board, other(me)).length
  const { black, white } = counts(state.board)
  const discs = me === BLACK ? black - white : white - black
  return score + mobility * 8 + discs * 2
}

function search(state: RevState, depth: number, alpha: number, beta: number): number {
  if (state.over) {
    const { black, white } = counts(state.board)
    const diff = state.turn === BLACK ? black - white : white - black
    return diff > 0 ? 10000 + diff : diff < 0 ? -10000 + diff : 0
  }
  if (depth <= 0) return evaluate(state)
  const moves = legalMoves(state.board, state.turn)
  let best = -Infinity
  for (const move of moves) {
    const next = place(state, move)
    const value =
      next.turn === state.turn
        ? search(next, depth - 1, alpha, beta)
        : -search(next, depth - 1, -beta, -alpha)
    best = Math.max(best, value)
    alpha = Math.max(alpha, value)
    if (alpha >= beta) break
  }
  return best
}

export function bestMove(state: RevState, depth = 3): number | null {
  const moves = legalMoves(state.board, state.turn)
  if (moves.length === 0) return null
  let best = moves[0]
  let score = -Infinity
  for (const move of moves) {
    const next = place(state, move)
    const value =
      next.turn === state.turn
        ? search(next, depth - 1, -Infinity, Infinity)
        : -search(next, depth - 1, -Infinity, Infinity)
    if (value > score) {
      score = value
      best = move
    }
  }
  return best
}
