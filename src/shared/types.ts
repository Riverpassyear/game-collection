/** Shared types & constants used by main, preload and renderer. */

export type GameCategory = 'cards' | 'puzzle' | 'board' | 'classic' | 'other'

export type GamePermission = 'storage' | 'score'

/** manifest.json of an importable game package (apiVersion 1). */
export interface GameManifest {
  id: string
  name: string
  version: string
  author?: string
  description?: string
  icon?: string
  entry: string
  apiVersion: number
  minAppVersion?: string
  category?: GameCategory
  permissions?: GamePermission[]
}

/** A game installed from a .zip package or registered from a local folder. */
export interface InstalledGame {
  id: string
  name: string
  version: string
  author?: string
  description?: string
  category: GameCategory
  iconUrl: string | null
  entry: string
  installedAt: number
  source: 'zip' | 'folder'
  dev: boolean
}

export interface GameStats {
  gameId: string
  bestScore: number
  wins: number
  plays: number
  bestTimeSec: number
  lastPlayedAt: number
}

export interface GameResult {
  gameId: string
  score: number
  won: boolean
  timeSec: number
}

export interface AppSettings {
  sound: boolean
  drawCount: 1 | 3
  showTimer: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  sound: true,
  drawCount: 1,
  showTimer: true
}

export type InstallOutcome =
  | { ok: true; game: InstalledGame }
  | { ok: false; canceled?: boolean; error?: string }

export interface SnapshotInfo {
  gameId: string
  updatedAt: number
}

export type DataDirOutcome =
  | { ok: true; dir: string; restartRequired: true }
  | { ok: false; canceled?: boolean; error?: string }

export type ExportOutcome =
  | { ok: true; path: string }
  | { ok: false; canceled?: boolean; error?: string }

export interface AppInfo {
  version: string
  electron: string
  chrome: string
  dataDir: string
  /** Absolute path of the current main-process log file, when available. */
  logPath: string | null
}

/** IDs reserved for built-in games; packages may not use them. */
export const RESERVED_GAME_IDS = [
  'solitaire',
  'spider',
  'freecell',
  'minesweeper',
  'hearts',
  'reversi'
] as const

/** Requests an imported game can make through the Arcade SDK. */
export type ArcadeRequestType =
  | 'ready'
  | 'score'
  | 'bestScore'
  | 'save'
  | 'load'
  | 'settings'
  | 'sound'
  | 'exit'

export interface ScoreOutcome {
  best: number
  isNewBest: boolean
}

/** Shape exposed to the renderer via contextBridge as `window.arcadeHost`. */
export interface ArcadeHostApi {
  games: {
    list(): Promise<InstalledGame[]>
    installZip(): Promise<InstallOutcome>
    installFolder(): Promise<InstallOutcome>
    uninstall(id: string): Promise<{ ok: boolean; error?: string }>
    reveal(id: string): Promise<void>
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: Partial<AppSettings>): Promise<AppSettings>
  }
  stats: {
    list(): Promise<Record<string, GameStats>>
    submit(result: GameResult): Promise<GameStats>
    play(gameId: string): Promise<GameStats>
    resetGame(gameId: string): Promise<GameStats>
  }
  saves: {
    list(): Promise<Record<string, SnapshotInfo>>
    save(gameId: string, data: unknown): Promise<void>
    load(gameId: string): Promise<unknown | null>
    clear(gameId: string): Promise<void>
  }
  arcade: {
    /** Bridge used by the launcher to serve SDK requests from a sandboxed game frame. */
    request(gameId: string, type: ArcadeRequestType, payload?: unknown): Promise<unknown>
  }
  app: {
    info(): Promise<AppInfo>
    openDataDir(): Promise<void>
    openLogs(): Promise<void>
    chooseDataDir(): Promise<DataDirOutcome>
    restart(): Promise<void>
    exportData(): Promise<ExportOutcome>
    resetData(): Promise<{ ok: boolean; error?: string }>
  }
  window: {
    minimize(): void
    toggleMaximize(): void
    close(): void
    toggleFullscreen(): void
    isMaximized(): Promise<boolean>
    isFullscreen(): Promise<boolean>
    onMaximizeChange(cb: (maximized: boolean) => void): () => void
    onFullscreenChange(cb: (fullscreen: boolean) => void): () => void
  }
}

export const IPC = {
  gamesList: 'games:list',
  gamesInstallZip: 'games:install-zip',
  gamesInstallFolder: 'games:install-folder',
  gamesUninstall: 'games:uninstall',
  gamesReveal: 'games:reveal',
  settingsGet: 'settings:get',
  settingsUpdate: 'settings:update',
  statsList: 'stats:list',
  statsSubmit: 'stats:submit',
  statsPlay: 'stats:play',
  arcadeRequest: 'arcade:request',
  appInfo: 'app:info',
  appOpenDataDir: 'app:open-data-dir',
  appOpenLogs: 'app:open-logs',
  appChooseDataDir: 'app:choose-data-dir',
  appRestart: 'app:restart',
  appExportData: 'app:export-data',
  appResetData: 'app:reset-data',
  statsResetGame: 'stats:reset-game',
  savesList: 'saves:list',
  savesSave: 'saves:save',
  savesLoad: 'saves:load',
  savesClear: 'saves:clear',
  winMinimize: 'window:minimize',
  winToggleMaximize: 'window:toggle-maximize',
  winClose: 'window:close',
  winIsMaximized: 'window:is-maximized',
  winMaximizedEvent: 'window:maximized-changed',
  winToggleFullscreen: 'window:toggle-fullscreen',
  winIsFullscreen: 'window:is-fullscreen',
  winFullscreenEvent: 'window:fullscreen-changed'
} as const
