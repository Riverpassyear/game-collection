import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import { playSound } from '../../lib/sound'
import { clearGameSnapshot, isGameSnapshot, useSnapshotSaver } from '../shared/snapshot'
import { PlayingCard } from '../shared/PlayingCard'
import { canPick, dealStock, move, newSpider, undo, type SpiderState, type SpiderSuits } from './engine'
import '../shared/mini.css'

interface Props {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

interface Selection {
  col: number
  index: number
}

const SUIT_LABEL: Record<SpiderSuits, string> = { 1: '单色', 2: '双色', 4: '四色' }

export default function SpiderGame({ host, settings, onExit, onStatsChanged }: Props): React.JSX.Element {
  const [seed, setSeed] = useState(() => Date.now())
  const [game, setGame] = useState<SpiderState>(() => newSpider(seed, 1))
  const [selected, setSelected] = useState<Selection | null>(null)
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
      .load('spider')
      .then((raw) => {
        if (!alive || !isGameSnapshot<SpiderState>(raw)) return
        const state = raw.state
        if (!Array.isArray(state.cols) || !Array.isArray(state.stock)) return
        setGame(state)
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
    'spider',
    ready && game.moves > 0 && !game.won ? { version: 1, elapsed, state: game } : null,
    ready
  )

  useEffect(() => {
    if (ready && game.won) void clearGameSnapshot('spider')
  }, [game.won, ready])

  useEffect(() => {
    if (game.won) return
    const timer = window.setInterval(() => {
      if (document.hasFocus() && !document.hidden) setElapsed((value) => value + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [game.won])

  useEffect(() => {
    if (!game.won || submitted.current) return
    submitted.current = true
    sfx('win')
    void host.stats
      .submit({ gameId: 'spider', score: Math.max(0, 500 + game.done * 100 - game.moves), won: true, timeSec: elapsed })
      .then(() => onStatsChanged())
      .catch(() => undefined)
  }, [game.won, game.done, game.moves, elapsed, host, onStatsChanged, sfx])

  const startNew = useCallback(
    (suits: SpiderSuits) => {
      submitted.current = false
      const nextSeed = Date.now()
      setSeed(nextSeed)
      setElapsed(0)
      setSelected(null)
      setGame(newSpider(nextSeed, suits))
      void clearGameSnapshot('spider')
      sfx('click')
    },
    [sfx]
  )

  const replayGame = useCallback(() => {
    submitted.current = false
    setElapsed(0)
    setSelected(null)
    setGame(newSpider(seed, game.suits))
    void clearGameSnapshot('spider')
    sfx('click')
  }, [game.suits, seed, sfx])

  const toColumn = useCallback(
    (col: number) => {
      if (!selected) return
      const next = move(game, selected.col, selected.index, col)
      if (next === game) {
        sfx('error')
        return
      }
      setGame(next)
      setSelected(null)
      sfx('click')
    },
    [game, selected, sfx]
  )

  const clickCard = useCallback(
    (col: number, index: number) => {
      if (selected) {
        if (selected.col === col) {
          if (index === selected.index) {
            setSelected(null)
            return
          }
          if (canPick(game, col, index)) {
            setSelected({ col, index })
            return
          }
        }
        const next = move(game, selected.col, selected.index, col)
        if (next !== game) {
          setGame(next)
          setSelected(null)
          sfx('click')
          return
        }
      }
      if (canPick(game, col, index)) {
        setSelected({ col, index })
        sfx('click')
      }
    },
    [game, selected, sfx]
  )

  const stock = useCallback(() => {
    const next = dealStock(game)
    if (next === game) {
      sfx('error')
      return
    }
    setGame(next)
    setSelected(null)
    sfx('click')
  }, [game, sfx])

  const back = useCallback(() => {
    const next = undo(game)
    if (next === game) {
      sfx('error')
      return
    }
    setGame(next)
    setSelected(null)
    sfx('click')
  }, [game, sfx])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onExit()
      if (event.key === 'n' || event.key === 'N') startNew(game.suits)
      if (event.key === 'r' || event.key === 'R') replayGame()
      if (event.key === 'u' || event.key === 'U') back()
      if (event.key === 'd' || event.key === 'D') stock()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [back, game.suits, onExit, replayGame, startNew, stock])

  const dealsLeft = Math.floor(game.stock.length / 10)

  return (
    <div className="mini-game">
      <div className="mini-bar">
        <div className="mini-seg">
          {([1, 2, 4] as SpiderSuits[]).map((suits) => (
            <button key={suits} className={game.suits === suits ? 'on' : ''} onClick={() => startNew(suits)}>
              {SUIT_LABEL[suits]}
            </button>
          ))}
        </div>
        <span className="mini-stat">
          已完成 <b>{game.done}</b> / 8
        </span>
        <span className="mini-stat">
          步数 <b>{game.moves}</b>
        </span>
        <span className="mini-stat">
          时间 <b>{elapsed}s</b>
        </span>
        <span className="spacer" />
        <button className="mini-btn ghost" onClick={back} disabled={game.history.length === 0}>
          撤销
        </button>
        <button className="mini-btn ghost" onClick={replayGame}>
          重新开始
        </button>
        <button className="mini-btn ghost" onClick={() => startNew(game.suits)}>
          新游戏
        </button>
        <button className="mini-btn primary" onClick={stock} disabled={dealsLeft === 0}>
          发牌 ({dealsLeft})
        </button>
      </div>

      <div className="mini-board scroll-board">
        <div className="spider-tableau">
          {game.cols.map((column, colIndex) => (
            <div
              key={colIndex}
              className={`spider-col ${selected?.col === colIndex ? 'hot' : ''}`}
              onClick={() => toColumn(colIndex)}
            >
              {column.cards.map((card, index) => {
                const hidden = index < column.down
                const picked = selected?.col === colIndex && selected.index <= index
                return (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    hidden={hidden}
                    selected={!hidden && picked}
                    onClick={(event) => {
                      event.stopPropagation()
                      if (!hidden) clickCard(colIndex, index)
                    }}
                  />
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mini-hint">
        {selected
          ? '再点目标列完成移动（只能叠在比它大 1 的牌上）'
          : game.cols.some((column) => column.cards.length === 0)
            ? '有列已空，先把它填上才能继续发牌'
            : '点选同花色顺子，再点目标列 · 发牌/D 发下一轮 · N 新游戏 · R 重开本局 · U 撤销'}
      </div>

      {game.won && (
        <div className="mini-overlay">
          <div className="mini-dialog">
            <h2>八组收齐</h2>
            <p>
              {game.moves} 步，用时 {elapsed} 秒。
            </p>
            <div className="actions">
              <button className="mini-btn primary" onClick={replayGame}>
                重新开始
              </button>
              <button className="mini-btn" onClick={() => startNew(game.suits)}>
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

