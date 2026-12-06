import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { ArcadeHostApi, AppSettings } from '@shared/types'
import { playSound } from '../../lib/sound'
import { TrophyIcon } from '../../components/Icons'
import { clearGameSnapshot, isGameSnapshot, useSnapshotSaver } from '../shared/snapshot'
import {
  SUITS,
  applyMove,
  autoFinish,
  canAutoFinish,
  canPlaceOnFoundation,
  canStack,
  newGame,
  rankLabel,
  suitSymbol,
  topCard,
  type Card,
  type GameState,
  type Move,
  type Suit
} from './engine'
import './solitaire.css'

export interface SolitaireProps {
  host: ArcadeHostApi
  settings: AppSettings
  onExit: () => void
  onStatsChanged: () => void
}

type DragSource =
  | { kind: 'waste' }
  | { kind: 'tableau'; pile: number; index: number }
  | { kind: 'foundation'; suit: Suit }

type DropTarget = { kind: 'tableau'; pile: number } | { kind: 'foundation'; suit: Suit }

interface DragState {
  source: DragSource
  cards: Card[]
  originX: number
  originY: number
  offsetX: number
  offsetY: number
  width: number
  active: boolean
  hover: DropTarget | null
}

function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function hitTest(x: number, y: number): DropTarget | null {
  const element = document.elementFromPoint(x, y)
  const target = element?.closest<HTMLElement>('[data-drop]')
  if (!target?.dataset.drop) return null
  const [kind, value] = target.dataset.drop.split(':')
  if (kind === 'tableau') return { kind: 'tableau', pile: Number(value) }
  if (kind === 'foundation' && SUITS.includes(value as Suit)) {
    return { kind: 'foundation', suit: value as Suit }
  }
  return null
}

function hoverKey(target: DropTarget | null): string {
  if (!target) return ''
  return target.kind === 'tableau' ? `tableau:${target.pile}` : `foundation:${target.suit}`
}

function distanceToRect(x: number, y: number, rect: DOMRect): number {
  const dx = Math.max(rect.left - x, 0, x - rect.right)
  const dy = Math.max(rect.top - y, 0, y - rect.bottom)
  return Math.hypot(dx, dy)
}

/** Whether the current drag could legally land on the target (used for snap + highlight). */
function isValidDrop(state: GameState, source: DragSource, target: DropTarget): boolean {
  const targetPile = target.kind === 'tableau' ? state.tableau[target.pile] : null
  if (target.kind === 'tableau' && !targetPile) return false

  if (source.kind === 'waste') {
    const card = topCard(state.waste)
    if (!card) return false
    if (target.kind === 'tableau') return canStack(card, topCard(targetPile!.cards))
    return card.suit === target.suit && canPlaceOnFoundation(card, state.foundations[target.suit])
  }

  if (source.kind === 'tableau') {
    const pile = state.tableau[source.pile]
    if (!pile) return false
    if (target.kind === 'tableau') {
      if (target.pile === source.pile) return false
      const moving = pile.cards.slice(source.index)
      return moving.length > 0 && canStack(moving[0], topCard(targetPile!.cards))
    }
    const card = topCard(pile.cards)
    return (
      !!card &&
      source.index === pile.cards.length - 1 &&
      card.suit === target.suit &&
      canPlaceOnFoundation(card, state.foundations[target.suit])
    )
  }

  if (target.kind !== 'tableau') return false
  const card = topCard(state.foundations[source.suit])
  return !!card && canStack(card, topCard(targetPile!.cards))
}

/** Direct hit, then the nearest legal pile within `radius` px. */
function findDropTarget(
  state: GameState,
  source: DragSource,
  x: number,
  y: number,
  radius = 56
): DropTarget | null {
  const direct = hitTest(x, y)
  if (direct && isValidDrop(state, source, direct)) return direct

  let best: DropTarget | null = null
  let bestDistance = radius
  const nodes = document.querySelectorAll<HTMLElement>('[data-drop]')
  for (const node of nodes) {
    const raw = node.dataset.drop
    if (!raw) continue
    const [kind, value] = raw.split(':')
    const candidate: DropTarget | null =
      kind === 'tableau'
        ? { kind: 'tableau', pile: Number(value) }
        : kind === 'foundation' && SUITS.includes(value as Suit)
          ? { kind: 'foundation', suit: value as Suit }
          : null
    if (!candidate || !isValidDrop(state, source, candidate)) continue
    const distance = distanceToRect(x, y, node.getBoundingClientRect())
    if (distance < bestDistance) {
      bestDistance = distance
      best = candidate
    }
  }
  return best
}

const PIP_LAYOUT: Record<number, Array<[number, number]>> = {
  2: [[50, 20], [50, 80]],
  3: [[50, 20], [50, 50], [50, 80]],
  4: [[28, 20], [72, 20], [28, 80], [72, 80]],
  5: [[28, 20], [72, 20], [50, 50], [28, 80], [72, 80]],
  6: [[28, 20], [72, 20], [28, 50], [72, 50], [28, 80], [72, 80]],
  7: [[28, 20], [72, 20], [50, 35], [28, 50], [72, 50], [28, 80], [72, 80]],
  8: [[28, 20], [72, 20], [50, 35], [28, 50], [72, 50], [50, 65], [28, 80], [72, 80]],
  9: [[28, 20], [72, 20], [28, 40], [72, 40], [50, 50], [28, 60], [72, 60], [28, 80], [72, 80]],
  10: [[28, 20], [72, 20], [50, 30], [28, 43], [72, 43], [28, 57], [72, 57], [50, 70], [28, 83], [72, 83]]
}

function CardFace({ card }: { card: Card }): React.JSX.Element {
  const red = card.suit === 'hearts' || card.suit === 'diamonds'
  const symbol = suitSymbol(card.suit)
  const label = rankLabel(card.rank)
  const pips = PIP_LAYOUT[card.rank]

  return (
    <div className={`card face ${red ? 'red' : 'black'}`}>
      <div className="card-corner tl">
        <span className="rank">{label}</span>
        <span className="suit">{symbol}</span>
      </div>
      <div className="card-body">
        {card.rank === 1 && <span className="ace-suit">{symbol}</span>}
        {pips &&
          pips.map(([x, y], index) => (
            <span key={index} className="pip" style={{ left: `${x}%`, top: `${y}%` }}>
              {symbol}
            </span>
          ))}
        {card.rank > 10 && (
          <div className="honor">
            <span className="honor-letter">{label}</span>
            <span className="honor-suit">{symbol}</span>
          </div>
        )}
      </div>
      <div className="card-corner br">
        <span className="rank">{label}</span>
        <span className="suit">{symbol}</span>
      </div>
    </div>
  )
}

function CardBack(): React.JSX.Element {
  return (
    <div className="card back">
      <div className="card-back-pattern">
        <span>♠</span>
      </div>
    </div>
  )
}

export default function SolitaireGame({
  host,
  settings,
  onExit,
  onStatsChanged
}: SolitaireProps): React.JSX.Element {
  const [seed, setSeed] = useState(() => Date.now())
  const [game, setGame] = useState<GameState>(() => newGame(seed, settings.drawCount))
  const [elapsed, setElapsed] = useState(0)
  const [ready, setReady] = useState(false)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [layout, setLayout] = useState({ cardWidth: 100, tableauHeight: 520 })

  const gameRef = useRef(game)
  const dragRef = useRef<DragState | null>(null)
  const soundRef = useRef(settings.sound)
  const submittedRef = useRef(false)
  const boardRef = useRef<HTMLDivElement>(null)
  const topRowRef = useRef<HTMLDivElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const previewPos = useRef({ x: 0, y: 0 })
  gameRef.current = game
  soundRef.current = settings.sound

  useEffect(() => {
    let alive = true
    void host.saves
      .load('solitaire')
      .then((raw) => {
        if (!alive || !isGameSnapshot<GameState>(raw)) return
        const state = raw.state
        if (!Array.isArray(state.tableau) || !state.foundations || typeof state.foundations !== 'object') return
        gameRef.current = state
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
    'solitaire',
    ready && game.moves > 0 && !game.won ? { version: 1, elapsed, state: game } : null,
    ready
  )

  useEffect(() => {
    if (ready && game.won) void clearGameSnapshot('solitaire')
  }, [game.won, ready])

  const sfx = useCallback((kind: 'click' | 'card' | 'win' | 'error') => {
    if (soundRef.current) playSound(kind)
  }, [])

  const commitDrag = useCallback((next: DragState | null) => {
    dragRef.current = next
    setDrag(next)
  }, [])

  const perform = useCallback(
    (move: Move) => {
      const previous = gameRef.current
      const next = applyMove(previous, move)
      if (next === previous) {
        if (move.type !== 'draw' && move.type !== 'undo') sfx('error')
        return
      }
      gameRef.current = next
      setGame(next)
      sfx(move.type === 'undo' ? 'click' : 'card')
    },
    [sfx]
  )

  const startNew = useCallback(() => {
    submittedRef.current = false
    const nextSeed = Date.now()
    setSeed(nextSeed)
    const next = newGame(nextSeed, settings.drawCount)
    gameRef.current = next
    setGame(next)
    setElapsed(0)
    commitDrag(null)
    void clearGameSnapshot('solitaire')
    sfx('click')
  }, [commitDrag, settings.drawCount, sfx])

  const replayDeal = useCallback(() => {
    submittedRef.current = false
    const next = newGame(seed, settings.drawCount)
    gameRef.current = next
    setGame(next)
    setElapsed(0)
    commitDrag(null)
    void clearGameSnapshot('solitaire')
    sfx('click')
  }, [commitDrag, seed, settings.drawCount, sfx])

  const finish = useCallback(() => {
    const next = autoFinish(gameRef.current)
    if (next === gameRef.current) return
    gameRef.current = next
    setGame(next)
    sfx('card')
  }, [sfx])

  const applyDrop = useCallback(
    (source: DragSource, target: DropTarget) => {
      if (source.kind === 'waste') {
        if (target.kind === 'tableau') {
          perform({ type: 'waste-to-tableau', pile: target.pile })
        } else {
          perform({ type: 'waste-to-foundation', suit: target.suit })
        }
        return
      }
      if (source.kind === 'foundation') {
        if (target.kind === 'tableau') {
          perform({ type: 'foundation-to-tableau', suit: source.suit, to: target.pile })
        }
        return
      }
      if (target.kind === 'tableau') {
        perform({ type: 'tableau-to-tableau', from: source.pile, index: source.index, to: target.pile })
      } else {
        perform({ type: 'tableau-to-foundation', from: source.pile })
      }
    },
    [perform]
  )

  const collect = useCallback(
    (source: DragSource) => {
      const state = gameRef.current
      if (source.kind === 'waste') {
        const card = topCard(state.waste)
        if (card && canPlaceOnFoundation(card, state.foundations[card.suit])) {
          perform({ type: 'waste-to-foundation', suit: card.suit })
        } else {
          sfx('error')
        }
        return
      }
      if (source.kind === 'tableau') {
        const pile = state.tableau[source.pile]
        const card = pile ? topCard(pile.cards) : undefined
        if (!card) return
        if (canPlaceOnFoundation(card, state.foundations[card.suit])) {
          perform({ type: 'tableau-to-foundation', from: source.pile })
        } else {
          sfx('error')
        }
      }
    },
    [perform, sfx]
  )

  useLayoutEffect(() => {
    const board = boardRef.current
    const topRow = topRowRef.current
    if (!board || !topRow) return

    const measure = (): void => {
      const width = Math.max(280, board.clientWidth - 4)
      const cardWidth = (width - 6 * 12) / 7
      setLayout({
        cardWidth,
        tableauHeight: Math.max(220, board.clientHeight - topRow.offsetHeight - 32)
      })
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(board)
    observer.observe(topRow)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const onPointerMove = (event: PointerEvent): void => {
      const current = dragRef.current
      if (!current) return
      // Self-heal a drag whose pointerup was lost (released outside the window).
      if (event.buttons === 0) {
        commitDrag(null)
        return
      }
      previewPos.current = {
        x: event.clientX - current.offsetX,
        y: event.clientY - current.offsetY
      }
      const preview = previewRef.current
      if (preview) {
        preview.style.transform = `translate3d(${previewPos.current.x}px, ${previewPos.current.y}px, 0)`
      }

      const active =
        current.active ||
        Math.hypot(event.clientX - current.originX, event.clientY - current.originY) > 3
      if (!active) return

      const hover = findDropTarget(gameRef.current, current.source, event.clientX, event.clientY)
      if (!current.active || hoverKey(hover) !== hoverKey(current.hover)) {
        commitDrag({ ...current, active: true, hover })
      }
    }

    const onPointerUp = (event: PointerEvent): void => {
      const current = dragRef.current
      if (current?.active) {
        const target = findDropTarget(gameRef.current, current.source, event.clientX, event.clientY)
        if (target) applyDrop(current.source, target)
      }
      commitDrag(null)
    }

    const cancelDrag = (): void => {
      if (dragRef.current) commitDrag(null)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('blur', cancelDrag)
    document.addEventListener('visibilitychange', cancelDrag)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('blur', cancelDrag)
      document.removeEventListener('visibilitychange', cancelDrag)
    }
  }, [applyDrop, commitDrag])

  useEffect(() => {
    if (game.won) return
    const timer = window.setInterval(() => {
      if (document.hasFocus() && !document.hidden) setElapsed((value) => value + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [game.won])

  useEffect(() => {
    if (!game.won || submittedRef.current) return
    submittedRef.current = true
    sfx('win')
    void host.stats
      .submit({ gameId: 'solitaire', score: game.score, won: true, timeSec: elapsed })
      .then(() => onStatsChanged())
      .catch(() => undefined)
  }, [game.won, game.score, elapsed, host, onStatsChanged, sfx])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'n' || event.key === 'N') startNew()
      else if (event.key === 'r' || event.key === 'R') replayDeal()
      else if (event.key === 'u' || event.key === 'U') perform({ type: 'undo' })
      else if (event.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [startNew, replayDeal, perform, onExit])

  const beginDrag = (
    event: ReactPointerEvent<HTMLElement>,
    source: DragSource,
    cards: Card[]
  ): void => {
    if (event.button !== 0 || game.won) return
    event.stopPropagation()
    // Only a legal red/black descending run can move as a group. This keeps a
    // mis-press on an exposed middle card from picking up the whole column.
    const run = cards.every((card, index) => index === 0 || canStack(card, cards[index - 1]))
    if (!run) {
      sfx('error')
      return
    }
    // A previous drag can survive if the button was released outside the window.
    // Clear it before starting the next one so we never reuse stale cards.
    if (dragRef.current) commitDrag(null)
    const element = event.currentTarget
    try {
      element.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture is best effort; window-level listeners still handle the drag.
    }
    const rect = element.getBoundingClientRect()
    previewPos.current = { x: rect.left, y: rect.top }
    commitDrag({
      source,
      cards,
      originX: event.clientX,
      originY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      active: false,
      hover: null
    })
  }

  useLayoutEffect(() => {
    if (!drag?.active || !previewRef.current) return
    previewRef.current.style.transform = `translate3d(${previewPos.current.x}px, ${previewPos.current.y}px, 0)`
  }, [drag?.active])

  const hoverClass = (target: DropTarget): string => {
    if (!drag?.active || !drag.hover) return ''
    if (drag.hover.kind !== target.kind) return ''
    if (target.kind === 'tableau' && drag.hover.kind === 'tableau') {
      return drag.hover.pile === target.pile ? 'drop-hot' : ''
    }
    if (target.kind === 'foundation' && drag.hover.kind === 'foundation') {
      return drag.hover.suit === target.suit ? 'drop-hot' : ''
    }
    return ''
  }

  const liftedIds = useMemo(() => {
    if (!drag?.active) return new Set<string>()
    return new Set(drag.cards.map((card) => card.id))
  }, [drag])

  const wasteTop = topCard(game.waste)
  const stockLeft = game.stock.length
  const autoReady = canAutoFinish(game)

  const fanForPile = (pile: { hidden: Card[]; cards: Card[] }, cardWidth: number): number => {
    const faceCount = pile.cards.length
    const base = clamp(cardWidth * 0.42, 30, 96)
    if (faceCount <= 1) return base
    const cardHeight = cardWidth * 1.4
    const backHeight = Math.min(14, base) * pile.hidden.length
    const available = layout.tableauHeight - cardHeight - backHeight - 12
    return Math.max(14, Math.min(base, available / (faceCount - 1)))
  }

  return (
    <div className="solitaire">
      <div className="soli-toolbar">
        <div className="soli-toolbar-group">
          <button type="button" className="soli-btn primary" onClick={startNew}>
            新游戏
          </button>
          <button type="button" className="soli-btn" onClick={replayDeal}>
            重开本局
          </button>
          <button
            type="button"
            className="soli-btn"
            onClick={() => perform({ type: 'undo' })}
            disabled={game.history.length === 0}
          >
            撤销
          </button>
          {autoReady && (
            <button type="button" className="soli-btn glow" onClick={finish}>
              自动完成
            </button>
          )}
        </div>
        <div className="soli-stats">
          <span>
            得分 <b>{game.score}</b>
          </span>
          <span>
            步数 <b>{game.moves}</b>
          </span>
          {settings.showTimer && (
            <span>
              时间 <b>{formatTime(elapsed)}</b>
            </span>
          )}
          <span>
            抽牌 <b>{game.drawCount === 3 ? '3 张' : '1 张'}</b>
          </span>
        </div>
      </div>

      <div className="soli-board" ref={boardRef}>
        <div className="soli-top-row" ref={topRowRef}>
          <div className="soli-slot">
            {stockLeft > 0 ? (
              <button
                type="button"
                className="stock-button"
                onClick={() => perform({ type: 'draw' })}
                aria-label={`从牌堆抽牌，剩余 ${stockLeft} 张`}
                title={`抽牌（剩余 ${stockLeft} 张）`}
              >
                <span className="stock-layer layer-3" />
                <span className="stock-layer layer-2" />
                <CardBack />
                <span className="stock-count">{stockLeft}</span>
              </button>
            ) : (
              <button
                type="button"
                className="card empty stock-empty"
                onClick={() => perform({ type: 'draw' })}
                aria-label="重新翻开牌堆"
                title="重新翻开牌堆"
              >
                <span className="stock-recycle">↻</span>
              </button>
            )}
          </div>

          <div className={`soli-slot waste-slot ${wasteTop ? '' : 'is-empty'}`}>
            {game.waste.slice(-3).map((card, index, list) => {
              const isTop = index === list.length - 1
              return (
                <div
                  key={card.id}
                  className={`waste-card ${isTop ? 'is-top' : ''} ${
                    liftedIds.has(card.id) ? 'is-lifted' : ''
                  }`}
                  style={{ left: `${index * 18}%`, zIndex: index }}
                  onDoubleClick={() => {
                    if (isTop) perform({ type: 'waste-to-foundation', suit: card.suit })
                  }}
                  onContextMenu={(event) => {
                    if (!isTop) return
                    event.preventDefault()
                    collect({ kind: 'waste' })
                  }}
                  onPointerDown={(event) => {
                    if (isTop) beginDrag(event, { kind: 'waste' }, [card])
                  }}
                >
                  <CardFace card={card} />
                </div>
              )
            })}
            {!wasteTop && <div className="card empty waste-empty">牌</div>}
          </div>

          <div className="soli-slot spacer" aria-hidden="true" />

          {SUITS.map((suit) => {
            const pile = game.foundations[suit]
            const top = topCard(pile)
            return (
              <div
                key={suit}
                className={`soli-slot foundation-slot ${hoverClass({ kind: 'foundation', suit })}`}
                data-drop={`foundation:${suit}`}
              >
                {top ? (
                  <div
                    className={`foundation-top ${
                      suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black'
                    } ${liftedIds.has(top.id) ? 'is-lifted' : ''}`}
                    onPointerDown={(event) =>
                      beginDrag(event, { kind: 'foundation', suit }, [top])
                    }
                  >
                    <CardFace card={top} />
                  </div>
                ) : (
                  <div className="card empty foundation-empty">{suitSymbol(suit)}</div>
                )}
              </div>
            )
          })}
        </div>

        <div className="soli-tableau" onContextMenu={(event) => event.preventDefault()}>
          {game.tableau.map((pile, pileIndex) => {
            const fan = fanForPile(pile, layout.cardWidth)
            return (
              <div
                key={pileIndex}
                className={`soli-column ${hoverClass({ kind: 'tableau', pile: pileIndex })}`}
                data-drop={`tableau:${pileIndex}`}
                style={{ '--fan': `${fan}px` } as CSSProperties}
              >
                {pile.hidden.map((card) => (
                  <CardBack key={card.id} />
                ))}
                {pile.cards.map((card, index) => {
                  const isTop = index === pile.cards.length - 1
                  return (
                    <div
                      key={card.id}
                      className={`tableau-card ${liftedIds.has(card.id) ? 'is-lifted' : ''}`}
                      onPointerDown={(event) =>
                        beginDrag(event, { kind: 'tableau', pile: pileIndex, index }, pile.cards.slice(index))
                      }
                      onContextMenu={(event) => {
                        event.preventDefault()
                        if (!isTop) return
                        collect({ kind: 'tableau', pile: pileIndex, index })
                      }}
                      onDoubleClick={() => {
                        if (!isTop) return
                        if (canPlaceOnFoundation(card, game.foundations[card.suit])) {
                          perform({ type: 'tableau-to-foundation', from: pileIndex })
                        }
                      }}
                    >
                      <CardFace card={card} />
                    </div>
                  )
                })}
                {pile.hidden.length === 0 && pile.cards.length === 0 && (
                  <div className="card empty tableau-empty" />
                )}
              </div>
            )
          })}
        </div>
      </div>

      <p className="soli-hint">
        拖拽移动牌组 · 右键自动上牌 · 双击上牌 · N 新游戏 · R 重开本局 · U 撤销 · Esc 返回
      </p>

      {game.won && (
        <div className="soli-win-backdrop">
          <div className="soli-win-panel">
            <div className="soli-win-icon">
              <TrophyIcon size={44} />
            </div>
            <h3>恭喜通关！</h3>
            <p>
              得分 <b>{game.score}</b> · 步数 <b>{game.moves}</b> · 用时{' '}
              <b>{formatTime(elapsed)}</b>
            </p>
            <div className="soli-win-actions">
              <button type="button" className="soli-btn primary" onClick={replayDeal}>
                重新开始
              </button>
              <button type="button" className="soli-btn" onClick={startNew}>
                开始新游戏
              </button>
              <button type="button" className="soli-btn" onClick={onExit}>
                返回游戏库
              </button>
            </div>
          </div>
        </div>
      )}

      {drag?.active && (
        <div
          className="drag-preview"
          ref={previewRef}
          style={{
            width: drag.width,
            transform: `translate3d(${previewPos.current.x}px, ${previewPos.current.y}px, 0)`
          }}
        >
          {drag.cards.map((card, index) => (
            <div
              key={card.id}
              className="drag-preview-card"
              style={
                index === 0
                  ? undefined
                  : ({ marginTop: -drag.width * 1.4 + clamp(drag.width * 0.42, 30, 96) } as CSSProperties)
              }
            >
              <CardFace card={card} />
            </div>
          ))}
          {drag.cards.length > 1 && <span className="drag-count">{drag.cards.length} 张</span>}
        </div>
      )}
    </div>
  )
}
