import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import type { IpcMainEvent, IpcMainInvokeEvent, OpenDialogOptions } from 'electron'
import { join, resolve, sep } from 'node:path'
import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import AdmZip from 'adm-zip'
import {
  DEFAULT_SETTINGS,
  IPC,
  type AppSettings,
  type ArcadeRequestType,
  type GameResult,
  type GameStats
} from '@shared/types'
import { writeCustomDataDir } from './data-location'
import type { GameManager } from './games/manager'
import { getLogFilePath, logError, logInfo, logWarn } from './logger'
import { clearSnapshot, listSnapshots, loadSnapshot, saveSnapshot } from './snapshots'
import type { JsonStore } from './store'

export interface IpcContext {
  manager: GameManager
  store: JsonStore
  appVersion: string
  dataDir: string
  /** Default ASCII profile used for the custom-location pointer. */
  defaultProfileDir: string
  isDev: boolean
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
      const game = ctx.manager.get(gameId)
      if (!game) throw new Error('游戏未安装')
      const permissions = game.manifest.permissions ?? []
      const requirePermission = (permission: 'score' | 'storage'): void => {
        if (!permissions.includes(permission)) {
          throw new Error(
            `游戏未声明 ${permission} 权限，无法${
              permission === 'score' ? '提交/读取成绩' : '读写存档'
            }；请在 manifest.json 的 permissions 中添加 "${permission}"`
          )
        }
      }

      const settings = await readSettings()
      const all = await readStats()
      const stats = all[gameId] ?? emptyStats(gameId)

      switch (type as ArcadeRequestType) {
        case 'ready':
          return { gameId, settings, bestScore: stats.bestScore, stats, permissions }
        case 'score': {
          requirePermission('score')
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
          requirePermission('score')
          return { best: stats.bestScore }
        case 'save': {
          requirePermission('storage')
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
          requirePermission('storage')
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

  ipcMain.handle(IPC.appChooseDataDir, async (event) => {
    ensureSender(event)
    if (ctx.isDev) {
      return { ok: false, error: '开发模式使用仓库内的固定数据目录' }
    }
    const win = ctx.getWindow()
    const options: OpenDialogOptions = {
      title: '选择数据目录（存档、游戏与日志）',
      properties: ['openDirectory', 'createDirectory']
    }
    const picked = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, canceled: true }
    }

    const target = resolve(picked.filePaths[0])
    const source = resolve(ctx.dataDir)
    const defaultProfile = resolve(ctx.defaultProfileDir)

    if (target === source) {
      return { ok: false, error: '当前已经使用这个目录' }
    }
    if (target.startsWith(source + sep) || source.startsWith(target + sep)) {
      return { ok: false, error: '新旧数据目录不能互相包含' }
    }

    try {
      const entries = await readdir(target).catch(() => [])
      if (entries.length > 0 && target !== defaultProfile) {
        return { ok: false, error: '请选择一个空文件夹作为新的数据目录' }
      }
      await mkdir(target, { recursive: true })
      await cp(source, target, { recursive: true, force: true })
      writeCustomDataDir(defaultProfile, target)
      logInfo('data directory changed', { from: source, to: target })
      return { ok: true, dir: target, restartRequired: true }
    } catch (err) {
      logError('data directory change failed', err)
      return { ok: false, error: `无法迁移数据：${(err as Error).message}` }
    }
  })

  ipcMain.handle(IPC.appRestart, async (event) => {
    ensureSender(event)
    logInfo('restart requested')
    app.relaunch()
    setTimeout(() => app.exit(0), 250)
  })

  ipcMain.handle(IPC.appExportData, async (event) => {
    ensureSender(event)
    const win = ctx.getWindow()
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')
    const options = {
      title: '导出游戏数据',
      defaultPath: `game-collection-backup-${stamp}.zip`,
      filters: [{ name: 'Zip 备份', extensions: ['zip'] }]
    }
    const picked = win
      ? await dialog.showSaveDialog(win, options)
      : await dialog.showSaveDialog(options)
    if (picked.canceled || !picked.filePath) {
      return { ok: false, canceled: true }
    }

    try {
      const zip = new AdmZip()
      for (const name of [
        'installed.json',
        'scores.json',
        'settings.json',
        'window-state.json',
        'sample-seeded.json'
      ]) {
        const file = join(ctx.dataDir, name)
        if (existsSync(file)) zip.addLocalFile(file)
      }
      for (const dir of ['saves', 'games']) {
        const folder = join(ctx.dataDir, dir)
        if (existsSync(folder)) zip.addLocalFolder(folder, dir)
      }
      zip.writeZip(picked.filePath)
      logInfo('data exported', { path: picked.filePath })
      return { ok: true, path: picked.filePath }
    } catch (err) {
      logError('data export failed', err)
      return { ok: false, error: `导出失败：${(err as Error).message}` }
    }
  })

  ipcMain.handle(IPC.appResetData, async (event) => {
    ensureSender(event)
    try {
      for (const name of ['games', 'saves']) {
        await rm(join(ctx.dataDir, name), { recursive: true, force: true })
      }
      for (const name of [
        'installed.json',
        'scores.json',
        'settings.json',
        'window-state.json',
        'sample-seeded.json'
      ]) {
        await rm(join(ctx.dataDir, name), { force: true })
      }
      logInfo('all game data reset', { dataDir: ctx.dataDir })
      return { ok: true }
    } catch (err) {
      logError('data reset failed', err)
      return { ok: false, error: `重置失败：${(err as Error).message}` }
    }
  })

  ipcMain.handle(IPC.statsResetGame, async (event, id: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9.-]{1,63}$/.test(id)) {
      throw new Error('参数不合法')
    }
    const all = await readStats()
    delete all[id]
    await ctx.store.write('scores.json', all)
    await clearSnapshot(ctx.dataDir, id)
    logInfo('game data cleared', { gameId: id })
    return emptyStats(id)
  })

  ipcMain.handle(IPC.savesList, async (event) => {
    ensureSender(event)
    return listSnapshots(ctx.dataDir)
  })

  ipcMain.handle(IPC.savesSave, async (event, id: unknown, data: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string') throw new Error('参数不合法')
    const result = await saveSnapshot(ctx.dataDir, id, data)
    if (!result.ok) throw new Error(result.error)
  })

  ipcMain.handle(IPC.savesLoad, async (event, id: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string') return null
    return loadSnapshot(ctx.dataDir, id)
  })

  ipcMain.handle(IPC.savesClear, async (event, id: unknown) => {
    ensureSender(event)
    if (typeof id !== 'string') return
    await clearSnapshot(ctx.dataDir, id)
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

  ipcMain.on(IPC.winToggleFullscreen, (event) => {
    ensureSender(event)
    const win = ctx.getWindow()
    if (!win) return
    win.setFullScreen(!win.isFullScreen())
  })

  ipcMain.handle(IPC.winIsFullscreen, async (event) => {
    ensureSender(event)
    return ctx.getWindow()?.isFullScreen() ?? false
  })
}
