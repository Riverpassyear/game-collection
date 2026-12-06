import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import { playSound } from '../../lib/sound'
import { clearGameSnapshot, isGameSnapshot, useSnapshotSaver } from '../shared/snapshot'
import { BLACK, WHITE, bestMove, counts, initial, legalMoves, place, type RevState } from './engine'
import '../shared/mini.css'

interface Props {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

export default function ReversiGame({ host, settings, onExit, onStatsChanged }: Props): React.JSX.Element {
  const [state, setState] = useState<RevState>(initial)
  const [history, setHistory] = useState<RevState[]>([])
  const [elapsed, setElapsed] = useState(0)
  const [ready, setReady] = useState(false)
  const submitted = useRef(false)
  const sound = useRef(settings.sound)
  sound.current = settings.sound

  const sfx = useCallback((kind: 'click' | 'win' | 'error') => {
    if (sound.current) playSound(kind)
  }, [])

  const score = counts(state.board)
  const hints = state.over ? [] : legalMoves(state.board, state.turn)

  useEffect(() => {
    let alive = true
    void host.saves
      .load('reversi')
      .then((raw) => {
        if (!alive || !isGameSnapshot<{ state: RevState; history: RevState[] }>(raw)) return
        const saved = raw.state
        if (!saved.state || !Array.isArray(saved.state.board)) return
        setState(saved.state)
        setHistory(Array.isArray(saved.history) ? saved.history : [])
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

  useSnapshotSaver(
    'reversi',
    ready && !state.over && history.length > 0
      ? { version: 1, elapsed, state: { state, history } }
      : null,
    ready
  )

  useEffect(() => {
    if (ready && state.over) void clearGameSnapshot('reversi')
  }, [ready, state.over])

  useEffect(() => {
    if (state.over) return
    const timer = window.setInterval(() => {
      if (document.hasFocus() && !document.hidden) setElapsed((value) => value + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [state.over])

  useEffect(() => {
    if (!state.over || submitted.current) return
    submitted.current = true
    const won = score.black > score.white
    sfx(won ? 'win' : 'error')
    void host.stats
      .submit({ gameId: 'reversi', score: score.black * 10, won, timeSec: elapsed })
      .then(() => onStatsChanged())
      .catch(() => undefined)
  }, [state.over, score.black, score.white, elapsed, host, onStatsChanged, sfx])

  useEffect(() => {
    if (state.over || state.turn !== WHITE) return
    const timer = window.setTimeout(() => {
      setState((current) => {
        if (current.over || current.turn !== WHITE) return current
        const move = bestMove(current, 3)
        return move === null ? current : place(current, move)
      })
    }, 320)
    return () => window.clearTimeout(timer)
  }, [state])

  const play = useCallback(
    (index: number) => {
      if (state.over || state.turn !== BLACK) return
      const next = place(state, index)
      if (next === state) {
        sfx('error')
        return
      }
      setHistory((items) => [...items.slice(-19), state])
      setState(next)
      sfx('click')
    },
    [state, sfx]
  )

  const undo = useCallback(() => {
    setHistory((items) => {
      if (items.length === 0) return items
      setState(items[items.length - 1])
      return items.slice(0, -1)
    })
    sfx('click')
  }, [sfx])

  const restart = useCallback(() => {
    submitted.current = false
    setElapsed(0)
    setHistory([])
    setState(initial())
    void clearGameSnapshot('reversi')
    sfx('click')
  }, [sfx])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onExit()
      if (event.key === 'n' || event.key === 'N') restart()
      if (event.key === 'u' || event.key === 'U') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onExit, restart, undo])

  return (
    <div className="mini-game">
      <div className="mini-bar">
        <span className="mini-stat">
          你 <b>{score.black}</b>
        </span>
        <span className="mini-stat">
          电脑 <b>{score.white}</b>
        </span>
        <span className="mini-stat">
          时间 <b>{elapsed}s</b>
        </span>
        <span className="spacer" />
        <button className="mini-btn ghost" onClick={undo} disabled={history.length === 0}>
          撤销
        </button>
        <button className="mini-btn ghost" onClick={restart}>
          新局
        </button>
      </div>

      <div className="mini-board">
        <div className="rev-board" onContextMenu={(event) => event.preventDefault()}>
          {state.board.map((disc, index) => {
            const canPlay = state.turn === BLACK && hints.includes(index)
            return (
              <button
                key={index}
                className={[
                  'rev-cell',
                  canPlay ? 'hint' : '',
                  state.last === index ? 'last' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => play(index)}
              >
                {disc === BLACK ? <span className="disc black" /> : null}
                {disc === WHITE ? <span className="disc white" /> : null}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mini-hint">
        {state.over
          ? score.black > score.white
            ? '你赢了'
            : score.black < score.white
              ? '电脑赢了'
              : '平局'
          : state.passed
            ? '电脑无子可下，轮到你继续'
            : state.turn === BLACK
              ? '轮到你落子（绿点为可下位置）'
              : '电脑思考中…'}
      </div>

      {state.over && (
        <div className="mini-overlay">
          <div className="mini-dialog">
            <h2>{score.black > score.white ? '你赢了' : score.black < score.white ? '电脑赢了' : '平局'}</h2>
            <p>
              你 {score.black} : {score.white} 电脑 · 用时 {elapsed} 秒
            </p>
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
