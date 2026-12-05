import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC,
  type AppInfo,
  type AppSettings,
  type ArcadeHostApi,
  type ArcadeRequestType,
  type GameResult,
  type GameStats,
  type InstallOutcome,
  type InstalledGame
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
    play: (gameId: string) => ipcRenderer.invoke(IPC.statsPlay, gameId) as Promise<GameStats>
  },
  arcade: {
    request: (gameId: string, type: ArcadeRequestType, payload?: unknown) =>
      ipcRenderer.invoke(IPC.arcadeRequest, gameId, type, payload) as Promise<unknown>
  },
  app: {
    info: () => ipcRenderer.invoke(IPC.appInfo) as Promise<AppInfo>,
    openDataDir: () => ipcRenderer.invoke(IPC.appOpenDataDir) as Promise<void>,
    openLogs: () => ipcRenderer.invoke(IPC.appOpenLogs) as Promise<void>
  },
  window: {
    minimize: () => ipcRenderer.send(IPC.winMinimize),
    toggleMaximize: () => ipcRenderer.send(IPC.winToggleMaximize),
    close: () => ipcRenderer.send(IPC.winClose),
    isMaximized: () => ipcRenderer.invoke(IPC.winIsMaximized) as Promise<boolean>,
    onMaximizeChange: (callback: (maximized: boolean) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void =>
        callback(maximized)
      ipcRenderer.on(IPC.winMaximizedEvent, listener)
      return () => {
        ipcRenderer.removeListener(IPC.winMaximizedEvent, listener)
      }
    }
  }
}

contextBridge.exposeInMainWorld('arcadeHost', api)
