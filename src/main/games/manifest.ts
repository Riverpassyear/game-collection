import type { GameCategory, GameManifest, GamePermission } from '@shared/types'
import { RESERVED_GAME_IDS } from '@shared/types'

const CATEGORIES: GameCategory[] = ['cards', 'puzzle', 'board', 'classic', 'other']
const PERMISSIONS: GamePermission[] = ['storage', 'score']
const ID_RE = /^[a-z0-9][a-z0-9.-]{1,63}$/

export const MAX_PACKAGE_BYTES = 80 * 1024 * 1024
export const MAX_PACKAGE_FILES = 800

/** Normalise a zip entry name. Returns null when the path must be rejected. */
export function normalizeEntryName(raw: string): string | null {
  if (!raw || raw.includes('\0')) return null
  const name = raw.replace(/\\/g, '/')
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return null
  const parts = name.split('/').filter((p) => p !== '' && p !== '.')
  if (parts.length === 0) return null
  if (parts.some((p) => p === '..')) return null
  return parts.join('/')
}

/** True when a manifest-relative path stays inside the package. */
export function isSafeRelativePath(raw: string): boolean {
  if (typeof raw !== 'string' || !raw) return false
  if (raw.includes('\0')) return false
  const name = raw.replace(/\\/g, '/')
  if (name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return false
  const parts = name.split('/').filter((p) => p !== '' && p !== '.')
  return parts.length > 0 && !parts.some((p) => p === '..')
}

export function compareVersions(a: string, b: string): number {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0)
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d > 0 ? 1 : -1
  }
  return 0
}

export interface ManifestCheck {
  ok: boolean
  manifest?: GameManifest
  error?: string
}

/** Short, human-readable preview of a JSON value for validation messages. */
function preview(value: unknown): string {
  if (value === undefined) return '未提供'
  if (typeof value === 'string') {
    return JSON.stringify(value.length > 48 ? `${value.slice(0, 48)}…` : value)
  }
  try {
    const text = JSON.stringify(value)
    return text && text.length > 64 ? `${text.slice(0, 64)}…` : text ?? String(value)
  } catch {
    return String(value)
  }
}

export function validateManifest(raw: unknown): ManifestCheck {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: `manifest.json 顶层必须是 JSON 对象（当前：${preview(raw)}）` }
  }
  const m = raw as Record<string, unknown>

  if (typeof m.id !== 'string' || !ID_RE.test(m.id)) {
    return {
      ok: false,
      error: `id 缺失或格式不正确：${preview(m.id)}（需 2–64 位小写字母、数字、点或短横线）`
    }
  }
  if ((RESERVED_GAME_IDS as readonly string[]).includes(m.id)) {
    return { ok: false, error: `id “${m.id}” 为内置游戏保留，请换一个 id` }
  }
  if (typeof m.name !== 'string' || !m.name.trim() || m.name.length > 40) {
    return { ok: false, error: `name 需为 1–40 个非空字符（当前：${preview(m.name)}）` }
  }
  if (typeof m.version !== 'string' || !/^\d+\.\d+\.\d+/.test(m.version)) {
    return { ok: false, error: `version 需为语义化版本，如 1.0.0（当前：${preview(m.version)}）` }
  }
  if (m.apiVersion !== 1) {
    return {
      ok: false,
      error: `不支持的 apiVersion：${preview(m.apiVersion)}（当前仅支持 1）`
    }
  }
  if (typeof m.entry !== 'string' || !isSafeRelativePath(m.entry)) {
    return {
      ok: false,
      error: `entry 必须是包内的相对路径，如 index.html（当前：${preview(m.entry)}）`
    }
  }

  let icon: string | undefined
  if (m.icon !== undefined) {
    if (typeof m.icon !== 'string' || !isSafeRelativePath(m.icon)) {
      return {
        ok: false,
        error: `icon 必须是包内的相对路径，如 icon.svg（当前：${preview(m.icon)}）`
      }
    }
    icon = m.icon
  }

  let category: GameCategory = 'other'
  if (m.category !== undefined) {
    if (typeof m.category !== 'string' || !CATEGORIES.includes(m.category as GameCategory)) {
      return {
        ok: false,
        error: `category 需为 ${CATEGORIES.join(' / ')}（当前：${preview(m.category)}）`
      }
    }
    category = m.category as GameCategory
  }

  const permissions: GamePermission[] = []
  if (m.permissions !== undefined) {
    if (!Array.isArray(m.permissions)) {
      return { ok: false, error: `permissions 必须是数组（当前：${preview(m.permissions)}）` }
    }
    for (const p of m.permissions) {
      if (typeof p !== 'string' || !PERMISSIONS.includes(p as GamePermission)) {
        return {
          ok: false,
          error: `未知权限：${preview(p)}（可用：${PERMISSIONS.join(' / ')}）`
        }
      }
      permissions.push(p as GamePermission)
    }
  }

  const manifest: GameManifest = {
    id: m.id,
    name: m.name.trim(),
    version: m.version,
    entry: m.entry.replace(/\\/g, '/'),
    apiVersion: 1,
    category,
    permissions
  }
  if (typeof m.author === 'string') manifest.author = m.author.slice(0, 60)
  if (typeof m.description === 'string') manifest.description = m.description.slice(0, 300)
  if (icon) manifest.icon = icon
  if (typeof m.minAppVersion === 'string') manifest.minAppVersion = m.minAppVersion

  return { ok: true, manifest }
}
