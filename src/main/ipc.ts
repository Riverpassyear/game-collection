import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { rm, stat } from 'node:fs/promises'
import {
  DEFAULT_SETTINGS,
  IPC,
  type AppSettings,
  type ArcadeRequestType,
  type GameResult,
  type GameStats
} from '@shared/types'
import type { GameManager } from './games/manager'
import { getLogFilePath, logError, logInfo, logWarn } from './logger'
import type { JsonStore } from './store'

export interface IpcContext {
  manager: GameManager
  store: JsonStore
  appVersion: string
  dataDir: string
  getWindow(): BrowserWindow | null
}

const MAX_SAVE_BYTES = 1024 * 1024

function emptyStats(gameId: string): GameStats {
  return {
    gameId,
    bestScore: 0,
    wins: 0,
    plays: 0,
    bestTimeSec: 0,
    lastPlayedAt: 0
  }
}

function sanitizeSettings(raw: Partial<AppSettings> | undefined): AppSettings {
  const source = raw ?? {}
  return {
    sound: typeof source.sound === 'boolean' ? source.sound : DEFAULT_SETTINGS.sound,
    drawCount: source.drawCount === 3 ? 3 : 1,
    showTimer:
      typeof source.showTimer === 'boolean' ? source.showTimer : DEFAULT_SETTINGS.showTimer
  }
}

function clampScore(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(1_000_000_000, Math.floor(n)))
}

export function registerIpc(ctx: IpcContext): void {
  const ensureSender = (event: IpcMainInvokeEvent | IpcMainEvent): void => {
    const win = ctx.getWindow()
    if (!win || event.sender !== win.webContents) {
      throw new Error('Unauthorized IPC sender')
    }
  }

  const readSettings = async (): Promise<AppSettings> => {
    const stored = await ctx.store.read<Partial<AppSettings>>('settings.json', {})
    return sanitizeSettings(stored)
  }

  const readStats = async (): Promise<Record<string, GameStats>> => {
    return ctx.store.read<Record<string, GameStats>>('scores.json', {})
  }

  const applyResult = async (result: GameResult): Promise<GameStats> => {
    const all = await readStats()
    const prev = all[result.gameId] ?? emptyStats(result.gameId)
    const score = clampScore(result.score)
    const timeSec = Math.max(0, Math.floor(Number(result.timeSec) || 0))
    const next: GameStats = {
      ...prev,
      gameId: result.gameId,
      bestScore: Math.max(prev.bestScore, score),
      wins: prev.wins + (result.won ? 1 : 0),
      lastPlayedAt: Date.now()
    }
    if (
      result.won &&
      timeSec > 0 &&
      (prev.bestTimeSec === 0 || timeSec < prev.bestTimeSec)
    ) {
      next.bestTimeSec = timeSec
    }
    all[result.gameId] = next
    await ctx.store.write('scores.json', all)
    return next
  }

  /** A play starts when the player opens a game, not when it submits a score. */
  const recordPlay = async (gameId: string): Promise<GameStats> => {
    const all = await readStats()
    const prev = all[gameId] ?? emptyStats(gameId)
    const next: GameStats = {
      ...prev,
      gameId,
      plays: prev.plays + 1,
      lastPlayedAt: Date.now()
    }
    all[gameId] = next
    await ctx.store.write('scores.json', all)
    return next
  }

  ipcMain.handle(IPC.gamesList, async (event) => {
    ensureSender(event)
    return ctx.manager.list()
  })

  ipcMain.handle(IPC.gamesInstallZip, async (event) => {
    ensureSender(event)
    const win = ctx.getWindow()
    const options = {
      title: '安装游戏包',
      filters: [{ name: '游戏包', extensions: ['zip'] }],
      properties: ['openFile' as const]
    }
    const picked = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false as const, canceled: true }
    }
    const zipPath = picked.filePaths[0]
    logInfo('install zip requested', { path: zipPath })
    const outcome = await ctx.manager.installZip(zipPath)
    if (outcome.ok) {
      logInfo('install zip succeeded', {
        path: zipPath,
        id: outcome.game.id,
        name: outcome.game.name
      })
    } else {
      logWarn('install zip failed', { path: zipPath, error: outcome.error })
    }
    return outcome
  })

  ipcMain.handle(IPC.gamesInstallFolder, async (event) => {
    ensureSender(event)
    const win = ctx.getWindow()
    const options = {
      title: '注册本地游戏文件夹（开发模式）',
      properties: ['openDirectory' as const]
    }
    const picked = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false as const, canceled: true }
    }
    const folder = picked.filePaths[0]
    logInfo('register game folder requested', { path: folder })
    const outcome = await ctx.manager.installFolder(folder)
    if (outcome.ok) {
      logInfo('register game folder succeeded', {
        path: folder,
        id: outcome.game.id,
        name: outcome.game.name
      })
    } else {
      logWarn('register game folder failed', { path: folder, error: outcome.error })
    }
    return outcome
  })

  ipcMain.handle(IPC.gamesUninstall, async (event, id: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string') return { ok: false, error: '参数不合法' }
    const outcome = await ctx.manager.uninstall(id)
    if (!outcome.ok) {
      logWarn('uninstall failed', { id, error: outcome.error })
      return outcome
    }
    logInfo('uninstalled game', { id })

    const all = await readStats()
    if (all[id]) {
      delete all[id]
      await ctx.store.write('scores.json', all)
    }
    await rm(ctx.store.pathOf(join('saves', `${id}.json`)), { force: true })
    return outcome
  })

  ipcMain.handle(IPC.gamesReveal, async (event, id: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string') return
    const game = ctx.manager.get(id)
    if (game) shell.showItemInFolder(game.dir)
  })

  ipcMain.handle(IPC.settingsGet, async (event) => {
    ensureSender(event)
    return readSettings()
  })

  ipcMain.handle(IPC.settingsUpdate, async (event, patch: unknown) => {
    ensureSender(event)
    const merged = sanitizeSettings({
      ...(await readSettings()),
      ...(typeof patch === 'object' && patch ? (patch as Partial<AppSettings>) : {})
    })
    await ctx.store.write('settings.json', merged)
    return merged
  })

  ipcMain.handle(IPC.statsList, async (event) => {
    ensureSender(event)
    return readStats()
  })

  ipcMain.handle(IPC.statsSubmit, async (event, result: GameResult) => {
    ensureSender(event)
    if (!result || typeof result.gameId !== 'string') {
      throw new Error('成绩数据不合法')
    }
    return applyResult(result)
  })

  ipcMain.handle(IPC.statsPlay, async (event, id: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string' || !id || id.length > 64) {
      throw new Error('参数不合法')
    }
    return recordPlay(id)
  })

  ipcMain.handle(
    IPC.arcadeRequest,
    async (event, gameId: unknown, type: unknown, payload: unknown) => {
      ensureSender(event)
      if (typeof gameId !== 'string' || typeof type !== 'string') {
        throw new Error('请求参数不合法')
      }
      if (!ctx.manager.get(gameId)) throw new Error('游戏未安装')

      const settings = await readSettings()
      const all = await readStats()
      const stats = all[gameId] ?? emptyStats(gameId)

      switch (type as ArcadeRequestType) {
        case 'ready':
          return { gameId, settings, bestScore: stats.bestScore, stats }
        case 'score': {
          const body = (payload ?? {}) as { score?: unknown; won?: unknown; timeSec?: unknown }
          const next = await applyResult({
            gameId,
            score: clampScore(body.score),
            won: Boolean(body.won),
            timeSec: Math.max(0, Math.floor(Number(body.timeSec) || 0))
          })
          return {
            best: next.bestScore,
            isNewBest: clampScore(body.score) >= next.bestScore && clampScore(body.score) > 0
          }
        }
        case 'bestScore':
          return { best: stats.bestScore }
        case 'save': {
          const body = payload as { data?: unknown }
          let serialized: string
          try {
            serialized = JSON.stringify(body?.data ?? null)
          } catch {
            throw new Error('存档数据无法序列化')
          }
          if (Buffer.byteLength(serialized, 'utf8') > MAX_SAVE_BYTES) {
            throw new Error('存档数据超过 1 MB 上限')
          }
          await ctx.store.write(join('saves', `${gameId}.json`), {
            savedAt: Date.now(),
            data: body?.data ?? null
          })
          return { ok: true }
        }
        case 'load': {
          const stored = await ctx.store.read<{ savedAt?: number; data?: unknown } | null>(
            join('saves', `${gameId}.json`),
            null
          )
          return stored ? stored.data ?? null : null
        }
        case 'settings':
          return settings
        case 'sound':
          return { ok: true }
        case 'exit':
          return { ok: true }
        default:
          throw new Error(`不支持的请求类型：${type}`)
      }
    }
  )

  ipcMain.handle(IPC.appInfo, async (event) => {
    ensureSender(event)
    return {
      version: ctx.appVersion,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      dataDir: ctx.dataDir,
      logPath: getLogFilePath()
    }
  })

  ipcMain.handle(IPC.appOpenDataDir, async (event) => {
    ensureSender(event)
    await shell.openPath(ctx.dataDir)
  })

  ipcMain.handle(IPC.appOpenLogs, async (event) => {
    ensureSender(event)
    const file = getLogFilePath()
    if (!file) {
      logWarn('open logs requested before logger initialised')
      return
    }
    try {
      await stat(file)
      shell.showItemInFolder(file)
    } catch {
      logError('log file is missing', { file })
      await shell.openPath(ctx.dataDir)
    }
  })

  ipcMain.on(IPC.winMinimize, (event) => {
    ensureSender(event)
    ctx.getWindow()?.minimize()
  })

  ipcMain.on(IPC.winToggleMaximize, (event) => {
    ensureSender(event)
    const win = ctx.getWindow()
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })

  ipcMain.on(IPC.winClose, (event) => {
    ensureSender(event)
    ctx.getWindow()?.close()
  })

  ipcMain.handle(IPC.winIsMaximized, async (event) => {
    ensureSender(event)
    return ctx.getWindow()?.isMaximized() ?? false
  })
}
