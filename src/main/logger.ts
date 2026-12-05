import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

const MAX_LOG_BYTES = 2 * 1024 * 1024
let logFile: string | null = null

function formatDetail(detail: unknown): string {
  if (detail === undefined) return ''
  if (detail instanceof Error) return ` ${detail.stack ?? detail.message}`
  if (typeof detail === 'string') return ` ${detail}`
  try {
    const text = JSON.stringify(detail)
    return text && text.length > 2000 ? ` ${text.slice(0, 2000)}…` : ` ${text}`
  } catch {
    return ` ${String(detail)}`
  }
}

/** Initialise the file logger. Safe to call more than once. */
export function initLogger(dataDir: string): void {
  try {
    const dir = join(dataDir, 'logs')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'main.log')
    if (existsSync(file) && statSync(file).size > MAX_LOG_BYTES) {
      const old = join(dir, 'main.old.log')
      rmSync(old, { force: true })
      renameSync(file, old)
    }
    logFile = file
    logInfo('logger ready', { dataDir })
  } catch (err) {
    console.error('[logger] initialisation failed:', err)
  }
}

export function getLogFilePath(): string | null {
  return logFile
}

function write(level: 'info' | 'warn' | 'error', message: string, detail?: unknown): void {
  const line = `[${new Date().toISOString()}] [${level}] ${message}${formatDetail(detail)}\n`
  if (logFile) {
    try {
      appendFileSync(logFile, line, 'utf8')
    } catch {
      // Logging must never take the app down.
    }
  }
  if (level === 'error') console.error(line.trimEnd())
  else if (level === 'warn') console.warn(line.trimEnd())
  else console.log(line.trimEnd())
}

export function logInfo(message: string, detail?: unknown): void {
  write('info', message, detail)
}

export function logWarn(message: string, detail?: unknown): void {
  write('warn', message, detail)
}

export function logError(message: string, detail?: unknown): void {
  write('error', message, detail)
}
