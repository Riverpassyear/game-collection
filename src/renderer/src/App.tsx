import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  type AppInfo,
  type AppSettings,
  type GameStats,
  type InstalledGame,
  type SnapshotInfo
} from '@shared/types'
import { AboutDialog } from './components/AboutDialog'
import { ConfirmDialog } from './components/ConfirmDialog'
import { LibraryView } from './components/LibraryView'
import { PlayView } from './components/PlayView'
import { SettingsDialog } from './components/SettingsDialog'
import { Sidebar, type NavKey } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { BUILTIN_GAMES } from './games/registry'

interface Toast {
  id: number
  kind: 'ok' | 'error'
  text: string
}

type DialogKey = 'settings' | 'about' | null

const host = window.arcadeHost

export default function App(): React.JSX.Element {
  const [nav, setNav] = useState<NavKey>('all')
  const [query, setQuery] = useState('')
  const [games, setGames] = useState<InstalledGame[]>([])
  const [stats, setStats] = useState<Record<string, GameStats>>({})
  const [snapshots, setSnapshots] = useState<Record<string, SnapshotInfo>>({})
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [importing, setImporting] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogKey>(null)
  const [confirm, setConfirm] = useState<InstalledGame | null>(null)
  const [uninstalling, setUninstalling] = useState(false)
  const [exitPrompt, setExitPrompt] = useState(false)
  const [restartPrompt, setRestartPrompt] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastSeq = useRef(0)

  const pushToast = useCallback((text: string, kind: Toast['kind'] = 'ok') => {
    const id = ++toastSeq.current
    setToasts((list) => [...list, { id, kind, text }])
    window.setTimeout(() => {
      setToasts((list) => list.filter((toast) => toast.id !== id))
    }, 4200)
  }, [])

  const loadGames = useCallback(async () => {
    const list = await host.games.list()
    setGames(list)
    return list
  }, [])

  const loadStats = useCallback(async () => {
    const list = await host.stats.list()
    setStats(list)
    return list
  }, [])

  const loadSnapshots = useCallback(async () => {
    const list = await host.saves.list()
    setSnapshots(list)
    return list
  }, [])

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [gameList, appSettings, gameStats, appInfo, saves] = await Promise.all([
          host.games.list(),
          host.settings.get(),
          host.stats.list(),
          host.app.info(),
          host.saves.list()
        ])
        if (!alive) return
        setGames(gameList)
        setSettings(appSettings)
        setStats(gameStats)
        setInfo(appInfo)
        setSnapshots(saves)
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '初始化失败', 'error')
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [pushToast])

  useEffect(() => {
    if (!activeId || dialog || confirm || exitPrompt) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setExitPrompt(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeId, dialog, confirm, exitPrompt])

  const importGame = useCallback(
    async (kind: 'zip' | 'folder') => {
      setImporting(true)
      try {
        const outcome =
          kind === 'zip' ? await host.games.installZip() : await host.games.installFolder()
        if (!outcome.ok) {
          if (!outcome.canceled) pushToast(outcome.error ?? '导入失败', 'error')
          return
        }
        await loadGames()
        setNav('mine')
        pushToast(`已导入「${outcome.game.name}」`, 'ok')
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '导入失败', 'error')
      } finally {
        setImporting(false)
      }
    },
    [loadGames, pushToast]
  )

  const play = useCallback((id: string) => {
    setActiveId(id)
    void host.stats
      .play(id)
      .then((next) => setStats((prev) => ({ ...prev, [id]: next })))
      .catch(() => undefined)
  }, [])

  const exitGame = useCallback(() => {
    setActiveId(null)
    setExitPrompt(false)
    void Promise.all([loadStats(), loadSnapshots()])
  }, [loadSnapshots, loadStats])

  const requestExit = useCallback(() => {
    setExitPrompt(true)
  }, [])

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = await host.settings.update(patch)
    setSettings(next)
  }, [])

  const chooseDataDir = useCallback(async () => {
    try {
      const outcome = await host.app.chooseDataDir()
      if (!outcome.ok) {
        if (!outcome.canceled) pushToast(outcome.error ?? '更改数据目录失败', 'error')
        return
      }
      setInfo((prev) => (prev ? { ...prev, dataDir: outcome.dir } : prev))
      pushToast('数据已迁移，重启后生效', 'ok')
      setRestartPrompt(true)
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '更改数据目录失败', 'error')
    }
  }, [pushToast])

  const exportData = useCallback(async () => {
    try {
      const outcome = await host.app.exportData()
      if (!outcome.ok) {
        if (!outcome.canceled) pushToast(outcome.error ?? '导出失败', 'error')
        return
      }
      pushToast(`已导出到 ${outcome.path}`, 'ok')
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '导出失败', 'error')
    }
  }, [pushToast])

  const resetData = useCallback(async () => {
    try {
      const result = await host.app.resetData()
      if (!result.ok) {
        pushToast(result.error ?? '重置失败', 'error')
        return
      }
      pushToast('数据已重置，正在重启…', 'ok')
      window.setTimeout(() => void host.app.restart(), 600)
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '重置失败', 'error')
    }
  }, [pushToast])

  const resetGameData = useCallback(
    async (id: string) => {
      try {
        const next = await host.stats.resetGame(id)
        setStats((prev) => ({ ...prev, [id]: next }))
        await loadSnapshots()
        pushToast('该游戏的数据已清零', 'ok')
      } catch (err) {
        pushToast(err instanceof Error ? err.message : '清零失败', 'error')
      }
    },
    [loadSnapshots, pushToast]
  )

  const revealGame = useCallback(
    (game: InstalledGame) => {
      void host.games.reveal(game.id)
    },
    []
  )

  const doUninstall = useCallback(async () => {
    if (!confirm) return
    setUninstalling(true)
    try {
      const result = await host.games.uninstall(confirm.id)
      if (!result.ok) {
        pushToast(result.error ?? '卸载失败', 'error')
        return
      }
      await loadGames()
      setConfirm(null)
      pushToast(`已卸载「${confirm.name}」`, 'ok')
    } catch (err) {
      pushToast(err instanceof Error ? err.message : '卸载失败', 'error')
    } finally {
      setUninstalling(false)
    }
  }, [confirm, loadGames, pushToast])

  if (!host) {
    return (
      <div className="fatal-screen">
        <h1>无法连接桌面内核</h1>
        <p>请通过 Electron 客户端启动游戏集锦。</p>
      </div>
    )
  }

  return (
    <div className="app">
      <TitleBar />
      <div className="app-body">
        {activeId === null ? (
          <Sidebar
            nav={nav}
            onNav={setNav}
            classicCount={BUILTIN_GAMES.length}
            importedCount={games.length}
            importing={importing}
            onImportZip={() => void importGame('zip')}
            onImportFolder={() => void importGame('folder')}
            onOpenSettings={() => setDialog('settings')}
            onOpenDataDir={() => void host.app.openDataDir()}
          />
        ) : null}
        <main className={`app-main${activeId ? ' playing' : ''}`}>
          {activeId ? (
            <PlayView
              activeId={activeId}
              games={games}
              stats={stats}
              settings={settings}
              host={host}
              onExit={requestExit}
              onStatsChanged={() => void loadStats()}
            />
          ) : (
            <LibraryView
              nav={nav}
              query={query}
              games={games}
              stats={stats}
              snapshots={snapshots}
              loading={loading}
              importing={importing}
              onQuery={setQuery}
              onPlay={play}
              onImportZip={() => void importGame('zip')}
              onImportFolder={() => void importGame('folder')}
              onUninstall={setConfirm}
              onReveal={revealGame}
              onOpenAbout={() => setDialog('about')}
            />
          )}
        </main>
      </div>

      {dialog === 'settings' ? (
        <SettingsDialog
          settings={settings}
          info={info}
          games={games}
          stats={stats}
          snapshots={snapshots}
          onUpdate={updateSettings}
          onClose={() => setDialog(null)}
          onOpenDataDir={() => void host.app.openDataDir()}
          onOpenLogs={() => void host.app.openLogs()}
          onChooseDataDir={() => void chooseDataDir()}
          onExportData={() => void exportData()}
          onResetData={() => void resetData()}
          onResetGame={(id) => void resetGameData(id)}
        />
      ) : null}

      {dialog === 'about' ? <AboutDialog onClose={() => setDialog(null)} /> : null}

      {confirm ? (
        <ConfirmDialog
          title="卸载游戏"
          danger
          busy={uninstalling}
          confirmLabel="卸载"
          message={
            <>
              确定要卸载 <strong>{confirm.name}</strong> 吗？游戏文件与成绩记录会一起删除。
            </>
          }
          onConfirm={() => void doUninstall()}
          onClose={() => setConfirm(null)}
        />
      ) : null}

      {exitPrompt ? (
        <ConfirmDialog
          title="退出当前对局？"
          confirmLabel="退出对局"
          message="本局进度已自动保存，下次可从「继续上局」恢复。"
          onConfirm={exitGame}
          onClose={() => setExitPrompt(false)}
        />
      ) : null}

      {restartPrompt ? (
        <ConfirmDialog
          title="需要重启"
          confirmLabel="立即重启"
          message="数据目录已迁移。重启应用后，存档、游戏包与日志都会使用新目录。"
          onConfirm={() => {
            setRestartPrompt(false)
            void host.app.restart()
          }}
          onClose={() => setRestartPrompt(false)}
        />
      ) : null}

      <div className="toast-stack">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.kind}`}>
            {toast.text}
          </div>
        ))}
      </div>
    </div>
  )
}
