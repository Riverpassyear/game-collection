import { cpSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { app, BrowserWindow, Menu, dialog, screen, shell } from 'electron'
import { IPC } from '@shared/types'
import { JsonStore } from './store'
import { GameManager } from './games/manager'
import { handleGameProtocol, registerGameScheme } from './games/protocol'
import {
  clearCustomDataDir,
  defaultDataDir,
  prepareDataDir,
  readCustomDataDir
} from './data-location'
import { registerIpc, type IpcContext } from './ipc'
import { initLogger, logError, logInfo, logWarn } from './logger'

// Must run before app.whenReady().
registerGameScheme()

const isDev = !app.isPackaged
const appDataDir = app.getPath('appData')
const defaultProfileDir = defaultDataDir(appDataDir)
let dataDir: string

if (isDev) {
  // Keep development state inside the repo and away from an installed copy.
  dataDir = join(app.getAppPath(), '.dev-data')
  app.setPath('userData', dataDir)
} else {
  // Chromium can refuse to start when its profile path contains non-ASCII
  // characters, so keep the default profile ASCII-only. Older builds used a
  // Chinese folder name; migrate that data once instead of losing it.
  const legacyDir = join(appDataDir, '游戏集锦')
  if (!existsSync(defaultProfileDir) && existsSync(legacyDir)) {
    try {
      renameSync(legacyDir, defaultProfileDir)
    } catch {
      try {
        cpSync(legacyDir, defaultProfileDir, { recursive: true })
      } catch {
        // A failed migration falls back to a fresh profile.
      }
    }
  }

  // A user-selected data directory lives outside the default profile. Keep the
  // pointer inside the default profile so it survives profile resets.
  const customDir = readCustomDataDir(defaultProfileDir)
  if (customDir && prepareDataDir(customDir)) {
    dataDir = customDir
  } else {
    if (customDir) clearCustomDataDir(defaultProfileDir)
    dataDir = defaultProfileDir
  }
  app.setPath('userData', dataDir)
}
app.setAppUserModelId('com.gamecollection.desktop')

// The single-instance lock runs before `ready`, so the directory must exist first.
mkdirSync(dataDir, { recursive: true })
initLogger(dataDir)

process.on('uncaughtException', (err) => {
  logError('uncaught exception', err)
})
process.on('unhandledRejection', (reason) => {
  logError('unhandled rejection', reason)
})

interface WindowState {
  x?: number
  y?: number
  width: number
  height: number
  maximized: boolean
}

const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1280,
  height: 820,
  maximized: false
}

let mainWindow: BrowserWindow | null = null
let store: JsonStore | null = null

function intersectsVisibleArea(state: WindowState): boolean {
  if (state.x === undefined || state.y === undefined) return false
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea
    const overlapX = Math.min(state.x! + state.width, area.x + area.width) - Math.max(state.x!, area.x)
    const overlapY = Math.min(state.y! + state.height, area.y + area.height) - Math.max(state.y!, area.y)
    return overlapX >= 120 && overlapY >= 120
  })
}

async function loadWindowState(jsonStore: JsonStore): Promise<WindowState> {
  const saved = await jsonStore.read<WindowState | null>('window-state.json', null)
  if (!saved || typeof saved.width !== 'number' || typeof saved.height !== 'number') {
    return { ...DEFAULT_WINDOW_STATE }
  }
  const state: WindowState = {
    width: Math.max(1024, Math.min(4096, Math.round(saved.width))),
    height: Math.max(680, Math.min(2400, Math.round(saved.height))),
    maximized: Boolean(saved.maximized),
    x: typeof saved.x === 'number' ? Math.round(saved.x) : undefined,
    y: typeof saved.y === 'number' ? Math.round(saved.y) : undefined
  }
  if (!intersectsVisibleArea(state)) {
    delete state.x
    delete state.y
  }
  return state
}

function captureWindowState(win: BrowserWindow): WindowState {
  const bounds = win.getNormalBounds()
  return {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    maximized: win.isMaximized()
  }
}

function createMainWindow(state: WindowState): BrowserWindow {
  // Keep the window inside the display's usable area — a 1280x820 default is
  // larger than a 1080p screen at 150% scaling.
  const area = screen.getDisplayMatching({
    x: state.x ?? 0,
    y: state.y ?? 0,
    width: state.width,
    height: state.height
  }).workArea
  const width = Math.max(1024, Math.min(state.width, area.width - 24))
  const height = Math.max(680, Math.min(state.height, area.height - 24))
  const x =
    state.x === undefined
      ? Math.round(area.x + (area.width - width) / 2)
      : Math.max(area.x, Math.min(state.x, area.x + area.width - width))
  const y =
    state.y === undefined
      ? Math.round(area.y + (area.height - height) / 2)
      : Math.max(area.y, Math.min(state.y, area.y + area.height - height))

  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    frame: false,
    backgroundColor: '#0a1020',
    title: '游戏集锦',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webviewTag: false
    }
  })

  const sendMaximizeState = (): void => {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC.winMaximizedEvent, win.isMaximized())
    }
  }
  win.on('maximize', sendMaximizeState)
  win.on('unmaximize', sendMaximizeState)

  const sendFullscreenState = (): void => {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC.winFullscreenEvent, win.isFullScreen())
    }
  }
  win.on('enter-full-screen', sendFullscreenState)
  win.on('leave-full-screen', sendFullscreenState)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && !input.control && !input.alt) {
      event.preventDefault()
      win.setFullScreen(!win.isFullScreen())
    }
  })

  win.once('ready-to-show', () => {
    if (state.maximized) win.maximize()
    win.show()
  })

  let saveTimer: NodeJS.Timeout | undefined
  const scheduleSave = (): void => {
    if (!store) return
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (!win.isDestroyed()) void store?.write('window-state.json', captureWindowState(win))
    }, 400)
  }
  win.on('resize', scheduleSave)
  win.on('move', scheduleSave)
  win.on('maximize', scheduleSave)
  win.on('unmaximize', scheduleSave)
  win.on('close', () => {
    if (saveTimer) clearTimeout(saveTimer)
    if (store && !win.isDestroyed()) void store.write('window-state.json', captureWindowState(win))
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event) => {
    event.preventDefault()
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[main] renderer gone:', details.reason)
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (isDev && devUrl) {
    void win.loadURL(devUrl)
    if (process.env['ARCADE_DEVTOOLS'] === '1') {
      win.webContents.openDevTools({ mode: 'detach' })
    }
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

async function start(): Promise<void> {
  Menu.setApplicationMenu(null)
  logInfo('app starting', {
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    dataDir,
    packaged: app.isPackaged
  })

  store = new JsonStore(dataDir)
  const manager = new GameManager(dataDir, store, app.getVersion())
  await manager.init()

  // First launch: install the bundled demo game once so the import pipeline is visible.
  if (manager.list().length === 0) {
    const seeded = await store.read<boolean>('sample-seeded.json', false)
    if (!seeded) {
      const sampleDir = app.isPackaged
        ? join(process.resourcesPath, 'samples', 'welcome')
        : resolve('samples/welcome')
      const outcome = await manager.installBundled(sampleDir)
      if (outcome.ok) {
        await store.write('sample-seeded.json', true)
        logInfo('bundled sample installed', { id: outcome.game.id })
      } else {
        logWarn('bundled sample not installed', { error: outcome.error })
      }
    }
  }

  handleGameProtocol(manager)

  const windowState = await loadWindowState(store)
  mainWindow = createMainWindow(windowState)

  const ctx: IpcContext = {
    manager,
    store,
    appVersion: app.getVersion(),
    dataDir,
    defaultProfileDir,
    isDev,
    getWindow: () => mainWindow
  }
  registerIpc(ctx)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && store) {
      void loadWindowState(store).then((state) => {
        mainWindow = createMainWindow(state)
      })
    }
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(start).catch((err: unknown) => {
    logError('failed to start', err)
    dialog.showErrorBox('启动失败', err instanceof Error ? err.message : String(err))
    app.quit()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
