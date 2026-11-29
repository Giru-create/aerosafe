type CacheEntry<T> = {
  value: T
  expiresAt: number
}

export class MemoryCache {
  private readonly entries = new Map<string, CacheEntry<unknown>>()
  private readonly ttlMs: number

  constructor(ttlMs = 10 * 60 * 1000) {
    this.ttlMs = ttlMs
  }

  get<T>(key: string): T | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (Date.now() >= entry.expiresAt) {
      this.entries.delete(key)
      return undefined
    }
    return entry.value as T
  }

  set<T>(key: string, value: T): void {
    this.entries.set(key, { value, expiresAt: Date.now() + this.ttlMs })
  }

  clear(): void {
    this.entries.clear()
  }
}

export const airQualityCache = new MemoryCache()

export function normalizedCacheKey(
  latitude: number,
  longitude: number,
  variables: readonly string[],
): string {
  const lat = latitude.toFixed(3)
  const lon = longitude.toFixed(3)
  return `${lat},${lon}:${[...variables].sort().join(',')}`
}
