import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import { playSound } from '../../lib/sound'
import {
  PLAYER_NAMES,
  ackTrick,
  aiPlay,
  legalCards,
  newGame,
  nextRound,
  passCards,
  playCard,
  roundPoints,
  type HeartsState,
  type HTrickCard
} from './engine'
import { PlayingCard } from '../shared/PlayingCard'
import { clearGameSnapshot, isGameSnapshot, useSnapshotSaver } from '../shared/snapshot'
import { rankLabel } from '../shared/cards'
import '../shared/mini.css'
import './hearts.css'

interface Props {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

const PASS_LABEL = ['不传牌', '向左传 3 张', '向右传 3 张', '向对家传 3 张']
const SEAT_CLASS = ['south', 'west', 'north', 'east'] as const

/** 传牌完成 → 停一下 → 收牌动画。 */
const FLY_DELAY = 900
const FLY_TIME = 1900

interface TrickReview {
  cards: HTrickCard[]
  winner: number
}

export default function HeartsGame({ host, settings, onExit, onStatsChanged }: Props): React.JSX.Element {
  const [state, setState] = useState<HeartsState>(() => newGame())
  const [elapsed, setElapsed] = useState(0)
  const [flying, setFlying] = useState(false)
  const [review, setReview] = useState<TrickReview | null>(null)
  const [showReview, setShowReview] = useState(false)
  const [ready, setReady] = useState(false)
  const submitted = useRef(false)
  const sound = useRef(settings.sound)
  sound.current = settings.sound

  const sfx = useCallback((kind: 'click' | 'win' | 'error') => {
    if (sound.current) playSound(kind)
  }, [])

  const myScore = state.players[0].score
  const over = state.phase === 'gameEnd'

  useEffect(() => {
    let alive = true
    void host.saves
      .load('hearts')
      .then((raw) => {
        if (!alive || !isGameSnapshot<HeartsState>(raw)) return
        const saved = raw.state
        if (!Array.isArray(saved.players) || !saved.players.every((player) => Array.isArray(player.hand))) return
        setState(saved)
        setElapsed(raw.elapsed)
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setReady(true)
      })
    return () => {
      alive = false
    }
  }, [host])

  const started =
    state.phase === 'play' ||
    state.phase === 'roundEnd' ||
    state.round > 1 ||
    state.history.length > 0 ||
    state.trick.length > 0 ||
    state.players.some((player) => player.taken.length > 0)

  useSnapshotSaver('hearts', ready && !over && started ? { version: 1, elapsed, state } : null, ready)

  useEffect(() => {
    if (ready && over) void clearGameSnapshot('hearts')
  }, [over, ready])

  useEffect(() => {
    if (over) return
    const timer = window.setInterval(() => {
      if (document.hasFocus() && !document.hidden) setElapsed((value) => value + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [over])

  useEffect(() => {
    if (!over || submitted.current) return
    submitted.current = true
    const won = myScore === Math.min(...state.players.map((player) => player.score))
    sfx(won ? 'win' : 'error')
    void host.stats
      .submit({ gameId: 'hearts', score: Math.max(0, 100 - myScore) * 10, won, timeSec: elapsed })
      .then(() => onStatsChanged())
      .catch(() => undefined)
  }, [over, myScore, state.players, elapsed, host, onStatsChanged, sfx])

  // 四张牌先停一下，再被赢家“吸”过去，然后清空。
  useEffect(() => {
    if (!state.lastTrick || state.lastWinner === null) return
    setReview({ cards: state.lastTrick, winner: state.lastWinner })
    console.info(
      '[hearts] trick',
      state.lastTrick.map((item) => `${PLAYER_NAMES[item.player]} ${item.card.suit}${rankLabel(item.card.rank)}`).join(' | '),
      'winner',
      PLAYER_NAMES[state.lastWinner]
    )
    const start = window.setTimeout(() => setFlying(true), FLY_DELAY)
    const done = window.setTimeout(() => {
      setFlying(false)
      setState((current) => ackTrick(current))
    }, FLY_TIME)
    return () => {
      window.clearTimeout(start)
      window.clearTimeout(done)
    }
  }, [state.lastTrick, state.lastWinner])

  useEffect(() => {
    if (state.phase !== 'play' || state.turn === 0 || state.lastTrick) return
    const timer = window.setTimeout(() => {
      setState((current) => {
        if (current.phase !== 'play' || current.turn === 0 || current.lastTrick) return current
        const card = aiPlay(current, current.turn)
        return card ? playCard(current, current.turn, card.id) : current
      })
    }, 620)
    return () => window.clearTimeout(timer)
  }, [state])

  const togglePass = useCallback((id: string) => {
    if (state.phase !== 'pass' || state.lastTrick) return
    setState((current) => {
      if (current.phase !== 'pass') return current
      const selected = current.selected.includes(id)
        ? current.selected.filter((item) => item !== id)
        : current.selected.length >= 3
          ? current.selected
          : [...current.selected, id]
      return { ...current, selected }
    })
    sfx('click')
  }, [state.phase, state.lastTrick, sfx])

  const confirmPass = useCallback(() => {
    setState((current) => passCards(current, 0, current.selected))
    sfx('click')
  }, [sfx])

  const play = useCallback(
    (id: string) => {
      setState((current) => {
        if (current.lastTrick) return current
        const next = playCard(current, 0, id)
        if (next === current) {
          sfx('error')
          return current
        }
        sfx('click')
        return next
      })
    },
    [sfx]
  )

  const restart = useCallback(() => {
    submitted.current = false
    setElapsed(0)
    setFlying(false)
    setState(newGame())
    void clearGameSnapshot('hearts')
    sfx('click')
  }, [sfx])

  const advance = useCallback(() => {
    setState((current) => nextRound(current, Date.now()))
    sfx('click')
  }, [sfx])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (showReview) setShowReview(false)
        else onExit()
      }
      if (event.key === 'n' || event.key === 'N') restart()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onExit, restart, showReview])

  const legal = state.phase === 'play' && state.turn === 0 ? new Set(legalCards(state, 0).map((item) => item.id)) : null
  const shown = state.trick.length > 0 ? state.trick : state.lastTrick ?? []
  const scoreOf = (seat: number): number => roundPoints(state.players[seat].taken)

  const seat = (index: number): React.JSX.Element => {
    const player = state.players[index]
    const points = scoreOf(index)
    return (
      <div key={index} className={`hearts-seat ${SEAT_CLASS[index]} ${state.turn === index ? 'turn' : ''}`}>
        <div className="hearts-seat-head">
          <b>{PLAYER_NAMES[index]}</b>
          <span>{player.hand.length} 张</span>
        </div>
        <div className="hearts-stack" aria-hidden>
          {Array.from({ length: player.hand.length }, (_, cardIndex) => (
            <span key={cardIndex} className="hearts-back" />
          ))}
        </div>
        <div className={`hearts-seat-score ${points > 0 ? 'hot' : ''}`}>
          <b>{points}</b>
          <span>本局</span>
          <i>总 {player.score}</i>
        </div>
      </div>
    )
  }

  const scoreTable = (
    <table className="hearts-scores">
      <thead>
        <tr>
          <th>局</th>
          {PLAYER_NAMES.map((name) => (
            <th key={name}>{name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {state.history.map((row, index) => (
          <tr key={index}>
            <td>{index + 1}</td>
            {row.map((value, seat) => (
              <td key={seat} className={value > 0 ? 'hot' : ''}>
                {value}
              </td>
            ))}
          </tr>
        ))}
        <tr className="total">
          <td>总分</td>
          {state.players.map((player, seat) => (
            <td key={seat}>{player.score}</td>
          ))}
        </tr>
      </tbody>
    </table>
  )

  return (
    <div className="mini-game hearts-game">
      <div className="mini-bar">
        <span className="mini-stat">
          第 <b>{state.round}</b> 局 · {PASS_LABEL[state.passDir]}
        </span>
        <span className="mini-stat">
          你 <b className="hearts-live">{scoreOf(0)}</b> 分 · 总 <b>{myScore}</b>
        </span>
        <span className="mini-stat">时间 {elapsed}s</span>
        <span className="mini-stat hearts-dir">↻ 顺时针</span>
        {state.phase === 'play' && state.turn === 0 && !state.lastTrick && (
          <span className="hearts-turn-chip">轮到你出牌</span>
        )}
        <span className={`hearts-broken ${state.broken ? 'on' : ''}`}>♥ {state.broken ? '已破' : '未破'}</span>
        <span className="spacer" />
        <span className="hearts-rules">红桃 1 分 · 黑桃 Q 13 分</span>
        <button className="mini-btn ghost" disabled={!review} onClick={() => setShowReview(true)}>
          上一墩
        </button>
        <button className="mini-btn ghost" onClick={restart}>
          新局
        </button>
      </div>

      <div className="hearts-stage">
        {seat(1)}
        {seat(2)}
        {seat(3)}

        <div className={`hearts-pool ${flying ? 'flying' : ''} winner-${state.lastWinner ?? 0}`}>
          {[1, 2, 3, 0].map((index) => {
            const played = shown.find((item) => item.player === index)
            return (
              <div key={index} className={`hearts-slot slot-${SEAT_CLASS[index]}`}>
                {played ? (
                  <PlayingCard
                    card={played.card}
                    dim={shown.length > 1 && played.card.suit !== shown[0].card.suit}
                  />
                ) : (
                  <span className="hearts-slot-label">{PLAYER_NAMES[index]}</span>
                )}
              </div>
            )
          })}
          <div className="hearts-pool-ring" />
        </div>

        <div className="hearts-you">
          <b>你</b>
          <span className={scoreOf(0) > 0 ? 'hot' : ''}>本局 {scoreOf(0)} 分</span>
          <span>总分 {myScore}</span>
        </div>
      </div>

      <div className="mini-hint">
        {state.message}
        {state.lastWinner !== null && flying ? ` · 四张牌飞向${PLAYER_NAMES[state.lastWinner]}` : ''}
      </div>

      <div className="hearts-hand">
        {state.players[0].hand.map((card) => {
          const selected = state.selected.includes(card.id)
          const dim = (legal !== null && !legal.has(card.id)) || !!state.lastTrick
          return (
            <PlayingCard
              key={card.id}
              card={card}
              selected={selected}
              dim={dim}
              onClick={() => {
                if (state.phase === 'pass') togglePass(card.id)
                else if (state.phase === 'play' && state.turn === 0) play(card.id)
              }}
            />
          )
        })}
      </div>

      {state.phase === 'pass' && (
        <div className="hearts-passbar">
          <span className="mini-stat">已选 {state.selected.length} / 3</span>
          <button className="mini-btn primary" disabled={state.selected.length !== 3} onClick={confirmPass}>
            传牌
          </button>
        </div>
      )}

      {showReview && review && (
        <div className="mini-overlay" onClick={() => setShowReview(false)}>
          <div className="mini-dialog" onClick={(event) => event.stopPropagation()}>
            <h2>上一墩</h2>
            <div className="hearts-review-grid">
              {review.cards.map((item) => (
                <div key={item.player} className={item.player === review.winner ? 'win' : ''}>
                  <PlayingCard card={item.card} />
                  <span>{PLAYER_NAMES[item.player]}</span>
                </div>
              ))}
            </div>
            <p>
              {review.cards.map((item) => `${item.card.suit}${rankLabel(item.card.rank)}`).join(' · ')}
              {' · '}
              {PLAYER_NAMES[review.winner]} 赢
            </p>
            <div className="actions">
              <button className="mini-btn primary" onClick={() => setShowReview(false)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {state.phase === 'roundEnd' && !state.lastTrick && (
        <div className="mini-overlay">
          <div className="mini-dialog hearts-settlement">
            <h2>第 {state.round} 局结算</h2>
            {scoreTable}
            <p className="hearts-total-line">{state.message}</p>
            <div className="actions">
              <button className="mini-btn primary" onClick={advance}>
                继续下一局
              </button>
              <button className="mini-btn" onClick={onExit}>
                返回大厅
              </button>
            </div>
          </div>
        </div>
      )}

      {over && !state.lastTrick && (
        <div className="mini-overlay">
          <div className="mini-dialog hearts-settlement">
            <h2>{myScore === Math.min(...state.players.map((player) => player.score)) ? '你赢了' : '本局结束'}</h2>
            {scoreTable}
            <div className="actions">
              <button className="mini-btn primary" onClick={restart}>
                再来一局
              </button>
              <button className="mini-btn" onClick={onExit}>
                返回大厅
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
