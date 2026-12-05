import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, ArcadeHostApi, ArcadeRequestType, InstalledGame } from '@shared/types'
import { playSound } from '../lib/sound'
import { RefreshIcon } from './Icons'

interface ImportedGameProps {
  game: InstalledGame
  settings: AppSettings
  host: ArcadeHostApi
  onExit: () => void
  onScore: () => void
}

interface GameMessage {
  source?: string
  id?: number
  type?: string
  payload?: Record<string, unknown>
}

function buildEntryUrl(game: InstalledGame): string {
  const entry = game.entry
    .replace(/^\/+/, '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/')
  return `arcade-game://${game.id}/${entry}`
}

export function ImportedGame({
  game,
  settings,
  host,
  onExit,
  onScore
}: ImportedGameProps): React.JSX.Element {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const statusRef = useRef(status)
  const onExitRef = useRef(onExit)
  const onScoreRef = useRef(onScore)
  statusRef.current = status
  onExitRef.current = onExit
  onScoreRef.current = onScore

  const url = buildEntryUrl(game)

  useEffect(() => {
    setStatus('loading')
    setError('')
    const timer = window.setTimeout(() => {
      if (statusRef.current === 'loading') {
        setStatus('error')
        setError('游戏入口在 15 秒内没有响应，请检查 manifest.json 的 entry 是否正确。')
      }
    }, 15000)
    return () => window.clearTimeout(timer)
  }, [game.id, reloadKey])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    let disposed = false

    const post = (message: Record<string, unknown>): void => {
      frame.contentWindow?.postMessage(message, '*')
    }

    const onMessage = async (event: MessageEvent): Promise<void> => {
      if (event.source !== frame.contentWindow) return
      const message = event.data as GameMessage
      if (!message || message.source !== 'arcade-game') return
      if (typeof message.id !== 'number') return
      const id = message.id
      const payload = message.payload ?? {}

      try {
        switch (message.type) {
          case 'ready': {
            const result = await host.arcade.request(game.id, 'ready')
            if (disposed) return
            post({ source: 'arcade-host', type: 'response', id, ok: true, result })
            post({
              source: 'arcade-host',
              type: 'event',
              event: 'settings',
              payload: await host.settings.get()
            })
            setStatus('ready')
            break
          }
          case 'exit': {
            post({ source: 'arcade-host', type: 'response', id, ok: true, result: { ok: true } })
            onExitRef.current()
            break
          }
          case 'sound': {
            const name = typeof payload.name === 'string' ? payload.name : 'click'
            if (name === 'win') playSound('win')
            else if (name === 'card') playSound('card')
            else if (name === 'error') playSound('error')
            else playSound('click')
            post({ source: 'arcade-host', type: 'response', id, ok: true, result: { ok: true } })
            break
          }
          case 'score': {
            const result = await host.stats.submit({
              gameId: game.id,
              score: Number(payload.score) || 0,
              won: Boolean(payload.won),
              timeSec: Number(payload.timeSec) || 0
            })
            if (disposed) return
            post({
              source: 'arcade-host',
              type: 'response',
              id,
              ok: true,
              result: { best: result.bestScore }
            })
            onScoreRef.current()
            break
          }
          default: {
            const result = await host.arcade.request(
              game.id,
              message.type as ArcadeRequestType,
              payload
            )
            if (disposed) return
            post({ source: 'arcade-host', type: 'response', id, ok: true, result })
            break
          }
        }
      } catch (err) {
        if (disposed) return
        post({
          source: 'arcade-host',
          type: 'response',
          id,
          ok: false,
          error: err instanceof Error ? err.message : '请求失败'
        })
      }
    }

    window.addEventListener('message', onMessage)
    return () => {
      disposed = true
      window.removeEventListener('message', onMessage)
    }
  }, [game.id, host, reloadKey])

  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage(
      { source: 'arcade-host', type: 'event', event: 'settings', payload: settings },
      '*'
    )
  }, [settings])

  const reload = useCallback(() => {
    setReloadKey((value) => value + 1)
  }, [])

  return (
    <div className="imported-game">
      <iframe
        key={reloadKey}
        ref={frameRef}
        className="game-frame"
        title={game.name}
        src={url}
        sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-modals"
        onLoad={() => {
          if (statusRef.current === 'loading') setStatus('ready')
        }}
      />
      {status === 'loading' ? (
        <div className="frame-overlay">
          <div className="spinner" />
          <p>正在启动 {game.name}…</p>
        </div>
      ) : null}
      {status === 'error' ? (
        <div className="frame-overlay error">
          <strong>无法启动游戏</strong>
          <p>{error}</p>
          <code>{url}</code>
          <div className="frame-overlay-actions">
            <button className="btn ghost" onClick={reload}>
              <RefreshIcon size={15} />
              重新载入
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
