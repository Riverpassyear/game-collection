import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'

/**
 * Tiny JSON store with an in-memory cache and atomic writes.
 * All writes are serialised through one chain to avoid interleaved corruption.
 */
export class JsonStore {
  private cache = new Map<string, unknown>()
  private writeChain: Promise<void> = Promise.resolve()

  constructor(private readonly root: string) {}

  pathOf(name: string): string {
    return join(this.root, name)
  }

  async read<T>(name: string, fallback: T): Promise<T> {
    if (this.cache.has(name)) {
      return structuredClone(this.cache.get(name)) as T
    }
    try {
      const raw = await fs.readFile(this.pathOf(name), 'utf8')
      const value = JSON.parse(raw) as T
      this.cache.set(name, value)
      return structuredClone(value)
    } catch {
      return structuredClone(fallback)
    }
  }

  async write<T>(name: string, value: T): Promise<void> {
    const snapshot = structuredClone(value)
    this.cache.set(name, snapshot)
    const target = this.pathOf(name)
    const tmp = `${target}.${process.pid}.tmp`
    this.writeChain = this.writeChain.then(async () => {
      await fs.mkdir(dirname(target), { recursive: true })
      await fs.writeFile(tmp, JSON.stringify(snapshot, null, 2), 'utf8')
      await fs.rename(tmp, target)
    })
    await this.writeChain
  }
}
