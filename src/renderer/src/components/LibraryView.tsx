import { useMemo } from 'react'
import type { GameStats, InstalledGame, SnapshotInfo } from '@shared/types'
import { BUILTIN_GAMES, renderBuiltinIcon, type BuiltinGame } from '../games/registry'
import { FolderIcon, PlayIcon, PlusIcon, SearchIcon, SparkIcon, TrashIcon, TrophyIcon } from './Icons'
import type { NavKey } from './Sidebar'

interface LibraryViewProps {
  nav: NavKey
  query: string
  games: InstalledGame[]
  stats: Record<string, GameStats>
  snapshots: Record<string, SnapshotInfo>
  loading: boolean
  importing: boolean
  onQuery: (value: string) => void
  onPlay: (id: string) => void
  onImportZip: () => void
  onImportFolder: () => void
  onUninstall: (game: InstalledGame) => void
  onReveal: (game: InstalledGame) => void
  onOpenAbout: () => void
}

const NAV_TITLE: Record<NavKey, { title: string; subtitle: string }> = {
  all: { title: '游戏库', subtitle: '经典纸牌与导入的小游戏，都在同一张桌面上。' },
  classic: { title: '经典系列', subtitle: '把 Win7 的快乐重新摆上桌面。' },
  recent: { title: '最近游玩', subtitle: '按上次游玩的顺序，随时接着来。' },
  mine: { title: '我的游戏', subtitle: '导入的 zip 游戏包与本地开发目录。' }
}

function matchesQuery(text: string, query: string): boolean {
  return query.length === 0 || text.toLowerCase().includes(query)
}

function scoreLine(stat: GameStats | undefined): string {
  if (!stat || stat.plays === 0) return '尚未开始'
  return `最佳 ${stat.bestScore.toLocaleString('zh-CN')} · 游玩 ${stat.plays} 次`
}

function ClassicCard({
  game,
  stat,
  onPlay
}: {
  game: BuiltinGame
  stat: GameStats | undefined
  onPlay: (id: string) => void
}): React.JSX.Element {
  return (
    <article className={`game-card${game.available ? '' : ' locked'}`}>
      <div className="game-art" style={{ background: game.accent }}>
        <div className="game-art-glow" />
        <div className="game-icon">{renderBuiltinIcon(game, 46)}</div>
        <span className={`game-ribbon${game.available ? '' : ' soon'}`}>
          {game.available ? '经典' : '即将推出'}
        </span>
      </div>
      <div className="game-body">
        <div className="game-title-row">
          <h3>{game.name}</h3>
          <span className="game-tag">{game.tagline}</span>
        </div>
        <p className="game-desc">{game.description}</p>
        <div className="game-foot">
          <span className="game-stat">
            {game.available ? scoreLine(stat) : '后续版本开放'}
          </span>
          <button
            className="btn primary small"
            disabled={!game.available}
            onClick={() => onPlay(game.id)}
          >
            {game.available ? (
              <>
                <PlayIcon size={13} />
                开始
              </>
            ) : (
              '敬请期待'
            )}
          </button>
        </div>
      </div>
    </article>
  )
}

function ImportedCard({
  game,
  stat,
  onPlay,
  onUninstall,
  onReveal
}: {
  game: InstalledGame
  stat: GameStats | undefined
  onPlay: (id: string) => void
  onUninstall: (game: InstalledGame) => void
  onReveal: (game: InstalledGame) => void
}): React.JSX.Element {
  return (
    <article className="game-card imported">
      <div className="game-art imported-art">
        <div className="game-art-glow" />
        {game.iconUrl ? (
          <img className="imported-icon" src={game.iconUrl} alt="" draggable={false} />
        ) : (
          <div className="imported-letter">{game.name.slice(0, 1)}</div>
        )}
        {game.dev ? <span className="game-ribbon dev">开发模式</span> : null}
      </div>
      <div className="game-body">
        <div className="game-title-row">
          <h3>{game.name}</h3>
          <span className="game-tag">v{game.version}</span>
        </div>
        <p className="game-desc">
          {game.description || (game.author ? `作者：${game.author}` : '导入的游戏包')}
        </p>
        <div className="game-foot">
          <span className="game-stat">{scoreLine(stat)}</span>
          <div className="game-actions">
            <button className="icon-btn" title="在文件夹中显示" onClick={() => onReveal(game)}>
              <FolderIcon size={16} />
            </button>
            <button
              className="icon-btn danger"
              title="卸载游戏"
              onClick={() => onUninstall(game)}
            >
              <TrashIcon size={16} />
            </button>
            <button className="btn primary small" onClick={() => onPlay(game.id)}>
              <PlayIcon size={13} />
              开始
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}

export function LibraryView({
  nav,
  query,
  games,
  stats,
  snapshots,
  loading,
  importing,
  onQuery,
  onPlay,
  onImportZip,
  onImportFolder,
  onUninstall,
  onReveal,
  onOpenAbout
}: LibraryViewProps): React.JSX.Element {
  const normalized = query.trim().toLowerCase()

  const classics = useMemo(
    () =>
      BUILTIN_GAMES.filter(
        (game) => matchesQuery(game.name, normalized) || matchesQuery(game.description, normalized)
      ),
    [normalized]
  )

  const imported = useMemo(
    () =>
      games.filter(
        (game) =>
          matchesQuery(game.name, normalized) ||
          matchesQuery(game.description ?? '', normalized) ||
          matchesQuery(game.author ?? '', normalized)
      ),
    [games, normalized]
  )

  const recent = useMemo(() => {
    const entries: Array<{ id: string; name: string; playedAt: number; builtin?: BuiltinGame; imported?: InstalledGame }> = []
    for (const game of BUILTIN_GAMES) {
      if (!game.available) continue
      const playedAt = stats[game.id]?.lastPlayedAt ?? 0
      if (playedAt > 0) entries.push({ id: game.id, name: game.name, playedAt, builtin: game })
    }
    for (const game of games) {
      const playedAt = stats[game.id]?.lastPlayedAt ?? 0
      if (playedAt > 0) entries.push({ id: game.id, name: game.name, playedAt, imported: game })
    }
    return entries.sort((a, b) => b.playedAt - a.playedAt)
  }, [games, stats])

  const lastPlayed = recent[0]

  const resumable = useMemo(() => {
    const builtinById = new Map(BUILTIN_GAMES.filter((game) => game.available).map((game) => [game.id, game]))
    const importedById = new Map(games.map((game) => [game.id, game]))
    return Object.entries(snapshots)
      .filter(([id]) => builtinById.has(id) || importedById.has(id))
      .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
      .map(([id, info]) => ({
        id,
        name: builtinById.get(id)?.name ?? importedById.get(id)?.name ?? id,
        updatedAt: info.updatedAt
      }))[0]
  }, [games, snapshots])

  const heroTarget = resumable
    ? { id: resumable.id, name: resumable.name }
    : lastPlayed
      ? { id: lastPlayed.id, name: lastPlayed.name }
      : { id: 'solitaire', name: '纸牌' }

  const totalPlays = Object.values(stats).reduce((sum, stat) => sum + stat.plays, 0)
  const totalWins = Object.values(stats).reduce((sum, stat) => sum + stat.wins, 0)

  const headline = NAV_TITLE[nav]

  const showHero = nav === 'all' || nav === 'classic' || nav === 'recent'
  const showClassics = nav === 'all' || nav === 'classic'
  const showImported = nav === 'all' || nav === 'mine'
  const showRecentList = nav === 'recent'

  return (
    <div className="library">
      <header className="library-head">
        <div>
          <h1>{headline.title}</h1>
          <p>{headline.subtitle}</p>
        </div>
        <div className="library-tools">
          <label className="search-box">
            <SearchIcon size={16} />
            <input
              value={query}
              placeholder="搜索游戏…"
              onChange={(event) => onQuery(event.target.value)}
            />
          </label>
          <button className="btn primary" disabled={importing} onClick={onImportZip}>
            <PlusIcon size={15} />
            导入游戏包
          </button>
          <button className="btn ghost" disabled={importing} onClick={onImportFolder} title="注册本地开发目录">
            <FolderIcon size={15} />
            开发目录
          </button>
        </div>
      </header>

      {showHero ? (
        <section className="hero">
          <div className="hero-copy">
            <span className="eyebrow">
              <SparkIcon size={14} />
              {resumable ? '对局已自动保存' : lastPlayed ? '接着上次的开局' : 'WIN7 经典 · 重新开局'}
            </span>
            <h2>{resumable ? `继续「${resumable.name}」` : lastPlayed ? `回到「${lastPlayed.name}」` : '一桌经典，随时开局'}</h2>
            <p>
              {resumable
                ? '上次没下完的牌局还在，计时和进度都替你留着。'
                : lastPlayed
                  ? '牌局、成绩和设置都会留在本地。洗牌之前，先看看上次的手气。'
                  : '纸牌已经摆好，导入机制也已就位——把未来的小游戏打包丢进来，就能一起玩。'}
            </p>
            <div className="hero-actions">
              <button className="btn primary large" onClick={() => onPlay(heroTarget.id)}>
                <PlayIcon size={16} />
                {resumable ? '继续上局' : lastPlayed ? '继续游戏' : '来一局纸牌'}
              </button>
              <button className="btn ghost large" onClick={onImportZip}>
                <PlusIcon size={16} />
                导入游戏包
              </button>
            </div>
            <div className="hero-stats">
              <span>
                <b>{games.length + BUILTIN_GAMES.filter((g) => g.available).length}</b> 款可玩
              </span>
              <span>
                <b>{totalPlays}</b> 次开局
              </span>
              <span>
                <b>{totalWins}</b> 场胜利
              </span>
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-glow" />
            <div className="hero-card hc-1">
              <span>A</span>
              <em>♠</em>
            </div>
            <div className="hero-card hc-2">
              <span>K</span>
              <em>♥</em>
            </div>
            <div className="hero-card hc-3">
              <span>Q</span>
              <em>♦</em>
            </div>
            <div className="hero-badge">
              <TrophyIcon size={16} />
              本地排行
            </div>
          </div>
        </section>
      ) : null}

      {showRecentList ? (
        <section className="section">
          <div className="section-head">
            <h2>游玩记录</h2>
            <span>{recent.length} 款玩过</span>
          </div>
          {recent.length === 0 ? (
            <div className="empty-state">
              <SparkIcon size={30} />
              <h3>还没有游玩记录</h3>
              <p>开一局纸牌，或导入你的第一个小游戏。</p>
              <button className="btn primary" onClick={() => onPlay('solitaire')}>
                开始纸牌
              </button>
            </div>
          ) : (
            <div className="game-grid">
              {recent.map((entry) => {
                const filtered = normalized.length === 0 || matchesQuery(entry.name, normalized)
                if (!filtered) return null
                if (entry.builtin) {
                  return (
                    <ClassicCard
                      key={entry.id}
                      game={entry.builtin}
                      stat={stats[entry.id]}
                      onPlay={onPlay}
                    />
                  )
                }
                if (entry.imported) {
                  return (
                    <ImportedCard
                      key={entry.id}
                      game={entry.imported}
                      stat={stats[entry.id]}
                      onPlay={onPlay}
                      onUninstall={onUninstall}
                      onReveal={onReveal}
                    />
                  )
                }
                return null
              })}
            </div>
          )}
        </section>
      ) : null}

      {showClassics ? (
        <section className="section">
          <div className="section-head">
            <h2>经典游戏</h2>
            <span>{classics.length} 款</span>
          </div>
          <div className="game-grid">
            {classics.map((game) => (
              <ClassicCard key={game.id} game={game} stat={stats[game.id]} onPlay={onPlay} />
            ))}
          </div>
        </section>
      ) : null}

      {showImported ? (
        <section className="section">
          <div className="section-head">
            <h2>我的游戏</h2>
            <span>{imported.length} 款导入</span>
          </div>
          {loading ? (
            <div className="skeleton-grid">
              <div className="skeleton-card" />
              <div className="skeleton-card" />
              <div className="skeleton-card" />
            </div>
          ) : imported.length === 0 ? (
            <div className="empty-state">
              <PlusIcon size={30} />
              <h3>还没有导入游戏</h3>
              <p>
                把入口页面和 manifest.json 打包成 zip，或直接注册本地开发目录。
                <button className="link-btn" onClick={onOpenAbout}>
                  查看游戏包规范
                </button>
              </p>
              <div className="empty-actions">
                <button className="btn primary" onClick={onImportZip}>
                  导入游戏包
                </button>
                <button className="btn ghost" onClick={onImportFolder}>
                  注册开发文件夹
                </button>
              </div>
            </div>
          ) : (
            <div className="game-grid">
              {imported.map((game) => (
                <ImportedCard
                  key={game.id}
                  game={game}
                  stat={stats[game.id]}
                  onPlay={onPlay}
                  onUninstall={onUninstall}
                  onReveal={onReveal}
                />
              ))}
              <button className="import-tile" onClick={onImportZip} disabled={importing}>
                <span className="import-tile-icon">
                  <PlusIcon size={22} />
                </span>
                <strong>{importing ? '正在导入…' : '导入新游戏'}</strong>
                <small>支持 zip 游戏包</small>
              </button>
            </div>
          )}
        </section>
      ) : null}

      {showHero && nav !== 'recent' ? (
        <footer className="library-foot">
          <span>游戏包 API v1 · 全部数据存放在本地</span>
          <button className="link-btn" onClick={onOpenAbout}>
            开发文档
          </button>
        </footer>
      ) : null}
    </div>
  )
}
