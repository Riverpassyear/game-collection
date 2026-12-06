import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

const LOCATION_FILE = 'data-location.json'

export interface DataLocation {
  dataDir: string
}

export function defaultDataDir(appData: string): string {
  return join(appData, 'GameCollection')
}

/** Read the custom data directory stored next to the default profile. */
export function readCustomDataDir(defaultDir: string): string | null {
  try {
    const raw = JSON.parse(readFileSync(join(defaultDir, LOCATION_FILE), 'utf8')) as DataLocation
    if (typeof raw.dataDir === 'string' && isAbsolute(raw.dataDir)) {
      return raw.dataDir
    }
  } catch {
    // No custom location configured (or the pointer is corrupt). Fall back.
  }
  return null
}

export function writeCustomDataDir(defaultDir: string, dataDir: string): void {
  mkdirSync(defaultDir, { recursive: true })
  writeFileSync(
    join(defaultDir, LOCATION_FILE),
    JSON.stringify({ dataDir } satisfies DataLocation, null, 2),
    'utf8'
  )
}

export function clearCustomDataDir(defaultDir: string): void {
  rmSync(join(defaultDir, LOCATION_FILE), { force: true })
}

/** Make sure a custom location is usable before pointing the profile at it. */
export function prepareDataDir(dir: string): boolean {
  try {
    mkdirSync(dir, { recursive: true })
    return existsSync(dir)
  } catch {
    return false
  }
}
