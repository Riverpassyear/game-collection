import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC,
  type AppInfo,
  type AppSettings,
  type ArcadeHostApi,
  type ArcadeRequestType,
  type DataDirOutcome,
  type ExportOutcome,
  type GameResult,
  type GameStats,
  type InstallOutcome,
  type InstalledGame,
  type SnapshotInfo
} from '@shared/types'

const api: ArcadeHostApi = {
  games: {
    list: () => ipcRenderer.invoke(IPC.gamesList) as Promise<InstalledGame[]>,
    installZip: () => ipcRenderer.invoke(IPC.gamesInstallZip) as Promise<InstallOutcome>,
    installFolder: () => ipcRenderer.invoke(IPC.gamesInstallFolder) as Promise<InstallOutcome>,
    uninstall: (id: string) =>
      ipcRenderer.invoke(IPC.gamesUninstall, id) as Promise<{ ok: boolean; error?: string }>,
    reveal: (id: string) => ipcRenderer.invoke(IPC.gamesReveal, id) as Promise<void>
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet) as Promise<AppSettings>,
    update: (patch: Partial<AppSettings>) =>
      ipcRenderer.invoke(IPC.settingsUpdate, patch) as Promise<AppSettings>
  },
  stats: {
    list: () => ipcRenderer.invoke(IPC.statsList) as Promise<Record<string, GameStats>>,
    submit: (result: GameResult) =>
      ipcRenderer.invoke(IPC.statsSubmit, result) as Promise<GameStats>,
    play: (gameId: string) => ipcRenderer.invoke(IPC.statsPlay, gameId) as Promise<GameStats>,
    resetGame: (gameId: string) =>
      ipcRenderer.invoke(IPC.statsResetGame, gameId) as Promise<GameStats>
  },
  saves: {
    list: () => ipcRenderer.invoke(IPC.savesList) as Promise<Record<string, SnapshotInfo>>,
    save: (gameId: string, data: unknown) =>
      ipcRenderer.invoke(IPC.savesSave, gameId, data) as Promise<void>,
    load: (gameId: string) => ipcRenderer.invoke(IPC.savesLoad, gameId) as Promise<unknown | null>,
    clear: (id: string) => ipcRenderer.invoke(IPC.savesClear, id) as Promise<void>
  },
  arcade: {
    request: (gameId: string, type: ArcadeRequestType, payload?: unknown) =>
      ipcRenderer.invoke(IPC.arcadeRequest, gameId, type, payload) as Promise<unknown>
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo) as Promise<AppInfo>,
    openDataDir: () => ipcRenderer.invoke(IPC.appOpenDataDir) as Promise<void>,
    openLogs: () => ipcRenderer.invoke(IPC.appOpenLogs) as Promise<void>,
    chooseDataDir: () => ipcRenderer.invoke(IPC.appChooseDataDir) as Promise<DataDirOutcome>,
    restart: () => ipcRenderer.invoke(IPC.appRestart) as Promise<void>,
    exportData: () => ipcRenderer.invoke(IPC.appExportData) as Promise<ExportOutcome>,
    resetData: () => ipcRenderer.invoke(IPC.appResetData) as Promise<{ ok: boolean; error?: string }>
  },
  window: {
    minimize: () => ipcRenderer.send(IPC.winMinimize),
    toggleMaximize: () => ipcRenderer.send(IPC.winToggleMaximize),
    close: () => ipcRenderer.send(IPC.winClose),
    toggleFullscreen: () => ipcRenderer.send(IPC.winToggleFullscreen),
    isMaximized: () => ipcRenderer.invoke(IPC.winIsMaximized) as Promise<boolean>,
    isFullscreen: () => ipcRenderer.invoke(IPC.winIsFullscreen) as Promise<boolean>,
    onMaximizeChange: (callback: (maximized: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void =>
        callback(maximized)
      ipcRenderer.on(IPC.winMaximizedEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.winMaximizedEvent, listener)
      }
    },
    onFullscreenChange: (callback: (fullscreen: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, fullscreen: boolean): void =>
        callback(fullscreen)
      ipcRenderer.on(IPC.winFullscreenEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.winFullscreenEvent, listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('arcadeHost', api)
