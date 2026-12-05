import { promises as fs } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { protocol } from 'electron'
import type { GameManager } from './manager'
import { ARCADE_SDK_SOURCE } from './sdk-source'

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.htm': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.cjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.bmp': 'image/bmp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}

const CSP = [
  "default-src 'self' data: blob:",
  "script-src 'self' 'unsafe-inline' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "connect-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
].join('; ')

const SDK_TAG = '<script src="/__arcade/sdk.js"></script>'

function injectSdk(html: string): string {
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (match) => `${match}${SDK_TAG}`)
  }
  if (/^\s*<!doctype[^>]*>/i.test(html)) {
    return html.replace(/^\s*<!doctype[^>]*>/i, (match) => `${match}${SDK_TAG}`)
  }
  return `${SDK_TAG}${html}`
}

function textResponse(message: string, status: number): Response {
  return new Response(message, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8' }
  })
}

function isTextMime(mime: string): boolean {
  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'image/svg+xml'
  )
}

/** Must be called before app.whenReady(). */
export function registerGameScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'arcade-game',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
      }
    }
  ])
}

export function handleGameProtocol(manager: GameManager): void {
  protocol.handle('arcade-game', async (request) => {
    let url: URL
    try {
      url = new URL(request.url)
    } catch {
      return textResponse('Bad request', 400)
    }

    let pathname: string
    try {
      pathname = decodeURIComponent(url.pathname)
    } catch {
      return textResponse('Bad request', 400)
    }

    if (pathname === '/__arcade/sdk.js') {
      return new Response(ARCADE_SDK_SOURCE, {
        headers: {
          'content-type': 'text/javascript; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff'
        }
      })
    }

    const id = url.hostname
    const game = manager.get(id)
    if (!game) return textResponse('Game not found', 404)

    const root = resolve(game.dir)
    const target = resolve(root, `.${pathname}`)
    if (target !== root && !target.startsWith(root + sep)) {
      return textResponse('Forbidden', 403)
    }

    let stat
    try {
      stat = await fs.stat(target)
    } catch {
      return textResponse('Not found', 404)
    }
    if (!stat.isFile()) return textResponse('Not found', 404)
    if (stat.size > 32 * 1024 * 1024) return textResponse('File too large', 413)

    let data: Buffer
    try {
      data = await fs.readFile(target)
    } catch {
      return textResponse('Unable to read file', 500)
    }

    const ext = extname(target).toLowerCase()
    const mime = MIME[ext] ?? 'application/octet-stream'
    const isHtml = ext === '.html' || ext === '.htm'
    const headers: Record<string, string> = {
      'content-type': isTextMime(mime) ? `${mime}; charset=utf-8` : mime,
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff'
    }

    if (isHtml) {
      headers['content-security-policy'] = CSP
      return new Response(injectSdk(data.toString('utf8')), { headers })
    }

    return new Response(new Uint8Array(data), { headers })
  })
}
