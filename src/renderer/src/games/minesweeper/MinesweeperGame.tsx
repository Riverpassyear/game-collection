import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import { playSound } from '../../lib/sound'
import { clearGameSnapshot, isGameSnapshot, useSnapshotSaver } from '../shared/snapshot'
import {
  LEVELS,
  newMine,
  remainingMines,
  restartBoard,
  reveal,
  toggleFlag,
  type Level,
  type MineState
} from './engine'
import '../shared/mini.css'

interface Props {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

const LEVEL_ORDER: Level[] = ['easy', 'medium', 'hard']

export default function MinesweeperGame({ host, settings, onExit, onStatsChanged }: Props): React.JSX.Element {
  const [board, setBoard] = useState(() => newMine('easy'))
  const [flagMode, setFlagMode] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [ready, setReady] = useState(false)
  const submitted = useRef(false)
  const sound = useRef(settings.sound)
  sound.current = settings.sound

  const sfx = useCallback((kind: 'click' | 'win' | 'error') => {
    if (sound.current) playSound(kind)
  }, [])

  useEffect(() => {
    let alive = true
    void host.saves
      .load('minesweeper')
      .then((raw) => {
        if (!alive || !isGameSnapshot<MineState>(raw)) return
        const state = raw.state
        if (!Array.isArray(state.cells) || typeof state.rows !== 'number') return
        setBoard(state)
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
    'minesweeper',
    ready && board.started && !board.over ? { version: 1, elapsed, state: board } : null,
    ready
  )

  useEffect(() => {
    if (ready && (board.over || board.won)) void clearGameSnapshot('minesweeper')
  }, [board.over, board.won, ready])

  useEffect(() => {
    if (!board.started || board.over) return
    const timer = window.setInterval(() => {
      if (document.hasFocus() && !document.hidden) setElapsed((value) => value + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [board.started, board.over])

  useEffect(() => {
    if (!board.won || submitted.current) return
    submitted.current = true
    sfx('win')
    void host.stats
      .submit({ gameId: 'minesweeper', score: Math.max(0, 999 - elapsed), won: true, timeSec: elapsed })
      .then(() => onStatsChanged())
      .catch(() => undefined)
  }, [board.won, elapsed, host, onStatsChanged, sfx])

  const reset = useCallback((level: Level) => {
    submitted.current = false
    setElapsed(0)
    setBoard(newMine(level))
    void clearGameSnapshot('minesweeper')
    sfx('click')
  }, [sfx])

  const replay = useCallback(() => {
    submitted.current = false
    setElapsed(0)
    setBoard((current) => restartBoard(current))
    void clearGameSnapshot('minesweeper')
    sfx('click')
  }, [sfx])

  const handleCell = useCallback(
    (index: number, flagged: boolean) => {
      if (board.over) return
      if (flagged || flagMode) {
        setBoard((current) => toggleFlag(current, index))
        sfx('click')
        return
      }
      setBoard((current) => {
        const next = reveal(current, index)
        if (next === current) return current
        sfx(next.over && !next.won ? 'error' : next.won ? 'win' : 'click')
        return next
      })
    },
    [board.over, flagMode, sfx]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onExit()
      if (event.key === 'n' || event.key === 'N') reset(board.level)
      if (event.key === 'r' || event.key === 'R') replay()
      if (event.key === 'f' || event.key === 'F') setFlagMode((value) => !value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [board.level, onExit, replay, reset])

  return (
    <div className="mini-game">
      <div className="mini-bar">
        <div className="mini-seg">
          {LEVEL_ORDER.map((level) => (
            <button key={level} className={board.level === level ? 'on' : ''} onClick={() => reset(level)}>
              {LEVELS[level].label}
            </button>
          ))}
        </div>
        <button className={`mini-btn ${flagMode ? 'on' : ''}`} onClick={() => setFlagMode((value) => !value)}>
          插旗模式 {flagMode ? '开' : '关'}
        </button>
        <button className="mini-btn ghost" onClick={replay} disabled={!board.started}>
          重新开始
        </button>
        <button className="mini-btn ghost" onClick={() => reset(board.level)}>
          新游戏
        </button>
        <span className="spacer" />
        <span className="mini-stat">
          剩余 <b>{remainingMines(board)}</b>
        </span>
        <span className="mini-stat">
          时间 <b>{elapsed}s</b>
        </span>
      </div>

      <div className="mini-board">
        <div
          className="mine-board"
          style={{ '--cols': board.cols, gridTemplateColumns: `repeat(${board.cols}, var(--cell))` } as CSSProperties}
          onContextMenu={(event) => event.preventDefault()}
        >
          {board.cells.map((cell, index) => {
            const open = cell.revealed
            const classes = ['mine-cell']
            if (open) classes.push('open')
            if (cell.flagged && !open) classes.push('flag')
            if (open && cell.mine) classes.push('mine')
            if (open && !cell.mine && cell.near > 0) classes.push('near', `n${cell.near}`)
            return (
              <button
                key={index}
                className={classes.join(' ')}
                onClick={() => handleCell(index, false)}
                onContextMenu={(event) => {
                  event.preventDefault()
                  handleCell(index, true)
                }}
              >
                {open ? (cell.mine ? '✹' : cell.near > 0 ? cell.near : '') : cell.flagged ? '⚑' : ''}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mini-hint">
        左键翻开 · 右键插旗 · 首击必安全 · F 插旗 · R 重开本局 · N 新游戏 · Esc 返回
      </div>

      {(board.won || (board.over && !board.won)) && (
        <div className="mini-overlay">
          <div className="mini-dialog">
            <h2>{board.won ? '排雷完成' : '踩到雷了'}</h2>
            <p>
              {board.won
                ? `用时 ${elapsed} 秒，剩余地雷全部标记完成。`
                : '别灰心，重新开一局再试试。'}
            </p>
            <div className="actions">
              <button className="mini-btn primary" onClick={replay}>
                重新开始
              </button>
              <button className="mini-btn" onClick={() => reset(board.level)}>
                开始新游戏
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
