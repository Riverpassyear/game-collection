import type { AppSettings, ArcadeHostApi, GameStats, InstalledGame } from '@shared/types'
import { getBuiltin, renderBuiltinIcon } from '../games/registry'
import { BackIcon } from './Icons'
import { ImportedGame } from './ImportedGame'

interface PlayViewProps {
  activeId: string
  games: InstalledGame[]
  stats: Record<string, GameStats>
  settings: AppSettings
  host: ArcadeHostApi
  onExit: () => void
  onStatsChanged: () => void
}

export function PlayView({
  activeId,
  games,
  stats,
  settings,
  host,
  onExit,
  onStatsChanged
}: PlayViewProps): React.JSX.Element {
  const builtin = getBuiltin(activeId)
  const imported = games.find((game) => game.id === activeId)
  const name = builtin?.name ?? imported?.name ?? '未知游戏'
  const version = imported?.version
  const stat = stats[activeId]

  let body: React.JSX.Element
  if (builtin?.available && builtin.component) {
    const Component = builtin.component
    body = (
      <Component host={host} settings={settings} onExit={onExit} onStatsChanged={onStatsChanged} />
    )
  } else if (builtin) {
    body = (
      <div className="unavailable-panel">
        <div className="unavailable-icon">{renderBuiltinIcon(builtin, 64)}</div>
        <h2>{builtin.name} 正在开发中</h2>
        <p>{builtin.description}</p>
        <p className="muted">首版先打磨纸牌与导入机制，后续版本会补齐这一款。</p>
        <button className="btn primary" onClick={onExit}>
          返回游戏库
        </button>
      </div>
    )
  } else if (imported) {
    body = (
      <ImportedGame
        game={imported}
        settings={settings}
        host={host}
        onExit={onExit}
        onScore={onStatsChanged}
      />
    )
  } else {
    body = (
      <div className="unavailable-panel">
        <h2>找不到这个游戏</h2>
        <p>它可能已被卸载，返回游戏库重新选择吧。</p>
        <button className="btn primary" onClick={onExit}>
          返回游戏库
        </button>
      </div>
    )
  }

  return (
    <div className="play-view">
      <div className="play-topbar">
        <button className="btn ghost small" onClick={onExit}>
          <BackIcon size={15} />
          游戏库
        </button>
        <div className="play-title">
          {builtin ? <span className="play-icon">{renderBuiltinIcon(builtin, 20)}</span> : null}
          <strong>{name}</strong>
          {version ? <span className="play-version">v{version}</span> : null}
        </div>
        <div className="play-extra">
          {imported?.dev ? <span className="pill dev">开发模式</span> : null}
          {stat && stat.bestScore > 0 ? (
            <span className="pill">最佳 {stat.bestScore.toLocaleString('zh-CN')}</span>
          ) : null}
        </div>
      </div>
      <div className="play-content">{body}</div>
    </div>
  )
}
