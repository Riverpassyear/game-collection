import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import { playSound } from '../../lib/sound'
import { clearGameSnapshot, isGameSnapshot, useSnapshotSaver } from '../shared/snapshot'
import { SUITS, type Suit } from '../shared/cards'
import { PlayingCard } from '../shared/PlayingCard'
import {
  autoFinish,
  canStack,
  capacity,
  isRun,
  move,
  newFree,
  sendToFoundation,
  top,
  undo,
  type FreeSource,
  type FreeState
} from './engine'
import '../shared/mini.css'

interface Props {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

interface Selection {
  kind: 'tableau' | 'free'
  col?: number
  index: number
}

type Target = { kind: 'tableau'; col: number } | { kind: 'free'; index: number } | { kind: 'foundation'; suit: Suit }

export default function FreeCellGame({ host, settings, onExit, onStatsChanged }: Props): React.JSX.Element {
  const [seed, setSeed] = useState(() => Date.now())
  const [game, setGame] = useState(() => newFree(seed))
  const [selected, setSelected] = useState<Selection | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [ready, setReady] = useState(false)
  const submitted = useRef(false)
  const sound = useRef(settings.sound)
  const noticeTimer = useRef(0)
  sound.current = settings.sound

  const warn = useCallback((message: string) => {
    setNotice(message)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600)
  }, [])

  const sfx = useCallback((kind: 'click' | 'win' | 'error') => {
    if (sound.current) playSound(kind)
  }, [])

  useEffect(() => {
    let alive = true
    void host.saves
      .load('freecell')
      .then((raw) => {
        if (!alive || !isGameSnapshot<FreeState>(raw)) return
        const state = raw.state
        if (!Array.isArray(state.tableau) || !state.foundation) return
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
    'freecell',
    ready && game.moves > 0 && !game.won ? { version: 1, elapsed, state: game } : null,
    ready
  )

  useEffect(() => {
    if (ready && game.won) void clearGameSnapshot('freecell')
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
      .submit({
        gameId: 'freecell',
        score: Math.max(0, 5000 - game.moves * 10 - elapsed * 2),
        won: true,
        timeSec: elapsed
      })
      .then(() => onStatsChanged())
      .catch(() => undefined)
  }, [game.won, game.moves, elapsed, host, onStatsChanged, sfx])

  const sourceOf = (selection: Selection): FreeSource =>
    selection.kind === 'tableau'
      ? { kind: 'tableau', col: selection.col ?? 0, index: selection.index }
      : { kind: 'free', index: selection.index }

  const moveTo = useCallback(
    (target: Target) => {
      if (!selected) return
      const source = sourceOf(selected)
      const next =
        target.kind === 'foundation'
          ? sendToFoundation(game, source)
          : move(game, source, target)
      if (next === game) {
        sfx('error')
        if (selected) {
          const cards =
            selected.kind === 'tableau'
              ? game.tableau[selected.col ?? 0].slice(selected.index)
              : [game.free[selected.index]]
          const first = cards[0]
          if (target.kind === 'tableau' && first) {
            const targetTop = top(game.tableau[target.col])
            if (targetTop && !canStack(first, targetTop)) {
              warn('只能放到大 1 且红黑交替的牌上')
            } else {
              const cap = capacity(game, source, target)
              if (cards.length > cap) warn(`空位不够：这组 ${cards.length} 张，当前最多搬 ${cap} 张`)
              else warn('这个位置放不下')
            }
          } else if (target.kind === 'foundation') {
            warn('基础堆只能按 A→K 同花色依次放')
          } else {
            warn('空当格只能放一张牌')
          }
        }
        return
      }
      setGame(next)
      setSelected(null)
      sfx('click')
    },
    [game, selected, sfx, warn]
  )

  const clickCard = useCallback(
    (col: number, index: number) => {
      if (selected?.kind === 'tableau' && selected.col === col) {
        setSelected(null)
        return
      }
      if (selected) {
        moveTo({ kind: 'tableau', col })
        return
      }
      if (!isRun(game.tableau[col].slice(index))) {
        sfx('error')
        warn('只能搬红黑交替的连续顺子')
        return
      }
      setSelected({ kind: 'tableau', col, index })
      sfx('click')
    },
    [game.tableau, moveTo, selected, sfx, warn]
  )

  const clickFree = useCallback(
    (index: number) => {
      if (selected) {
        if (selected.kind === 'free' && selected.index === index) {
          setSelected(null)
          return
        }
        moveTo({ kind: 'free', index })
        return
      }
      if (game.free[index]) {
        setSelected({ kind: 'free', index })
        sfx('click')
      }
    },
    [game.free, moveTo, selected, sfx]
  )

  const quickFoundation = useCallback(
    (source: FreeSource) => {
      const next = sendToFoundation(game, source)
      if (next === game) {
        sfx('error')
        return
      }
      setGame(next)
      setSelected(null)
      sfx('click')
    },
    [game, sfx]
  )

  const finish = useCallback(() => {
    const next = autoFinish(game)
    if (next === game) {
      sfx('error')
      return
    }
    setGame(next)
    setSelected(null)
    sfx('click')
  }, [game, sfx])

  const startNew = useCallback(() => {
    submitted.current = false
    const nextSeed = Date.now()
    setSeed(nextSeed)
    setElapsed(0)
    setSelected(null)
    setNotice(null)
    setGame(newFree(nextSeed))
    void clearGameSnapshot('freecell')
    sfx('click')
  }, [sfx])

  const replayGame = useCallback(() => {
    submitted.current = false
    setElapsed(0)
    setSelected(null)
    setNotice(null)
    setGame(newFree(seed))
    void clearGameSnapshot('freecell')
    sfx('click')
  }, [seed, sfx])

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
      if (event.key === 'n' || event.key === 'N') startNew()
      if (event.key === 'r' || event.key === 'R') replayGame()
      if (event.key === 'u' || event.key === 'U') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [back, onExit, replayGame, startNew])

  const selectedSource = selected ? sourceOf(selected) : null

  return (
    <div className="mini-game">
      <div className="mini-bar">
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
        <button className="mini-btn ghost" onClick={finish}>
          自动收牌
        </button>
        <button className="mini-btn ghost" onClick={replayGame}>
          重新开始
        </button>
        <button className="mini-btn ghost" onClick={startNew}>
          新游戏
        </button>
      </div>

      <div className="fc-top">
        {game.free.map((card, index) => (
          <button key={index} className="fc-slot" onClick={() => clickFree(index)}>
            {card ? (
              <PlayingCard
                card={card}
                selected={selected?.kind === 'free' && selected.index === index}
                onDoubleClick={(event) => {
                  event.stopPropagation()
                  quickFoundation({ kind: 'free', index })
                }}
                onContextMenu={(event) => {
                  event.preventDefault()
                  quickFoundation({ kind: 'free', index })
                }}
              />
            ) : (
              '空'
            )}
          </button>
        ))}
        <span style={{ width: 14 }} />
        {SUITS.map((suit) => {
          const cards = game.foundation[suit]
          const topCard = cards[cards.length - 1]
          return (
            <button key={suit} className="fc-slot" onClick={() => moveTo({ kind: 'foundation', suit })}>
              {topCard ? (
                <PlayingCard card={topCard} />
              ) : (
                <span className={`fc-suit ${suit === '♥' || suit === '♦' ? 'red' : ''}`}>{suit}</span>
              )}
            </button>
          )
        })}
      </div>

      <div className="mini-board scroll-board">
        <div className="fc-tableau">
          {game.tableau.map((col, colIndex) => (
            <div
              key={colIndex}
              className={`fc-col ${selected?.kind === 'tableau' && selected.col === colIndex ? 'hot' : ''}`}
              onClick={() => moveTo({ kind: 'tableau', col: colIndex })}
            >
              {col.map((card, index) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  selected={
                    selected?.kind === 'tableau' && selected.col === colIndex && selected.index <= index
                  }
                  onClick={(event) => {
                    event.stopPropagation()
                    clickCard(colIndex, index)
                  }}
                  onDoubleClick={(event) => {
                    event.stopPropagation()
                    quickFoundation({ kind: 'tableau', col: colIndex, index })
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault()
                    quickFoundation({ kind: 'tableau', col: colIndex, index })
                  }}
                />
              ))}
              {col.length === 0 && selectedSource ? (
                <span className="mini-hint" style={{ padding: 6 }}>
                  放这里
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className={`mini-hint ${notice ? 'notice' : ''}`}>
        {notice
          ? notice
          : selected
            ? '再点目标牌堆 / 空格完成移动 · 双击或右键自动上基础堆'
            : '点选牌组，再点目标位置 · 空当格只能放一张 · N 新游戏 · R 重开本局 · U 撤销'}
      </div>

      {game.won && (
        <div className="mini-overlay">
          <div className="mini-dialog">
            <h2>通关</h2>
            <p>
              {game.moves} 步，用时 {elapsed} 秒。
            </p>
            <div className="actions">
              <button className="mini-btn primary" onClick={replayGame}>
                重新开始
              </button>
              <button className="mini-btn" onClick={startNew}>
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

