import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryCache, normalizedCacheKey } from './cache'

afterEach(() => vi.useRealTimers())

describe('MemoryCache', () => {
  it('returns values before TTL expiry', () => {
    vi.useFakeTimers()
    const cache = new MemoryCache(100)
    cache.set('key', 'value')
    vi.advanceTimersByTime(99)
    expect(cache.get('key')).toBe('value')
  })

  it('expires values at the TTL', () => {
    vi.useFakeTimers()
    const cache = new MemoryCache(100)
    cache.set('key', 'value')
    vi.advanceTimersByTime(100)
    expect(cache.get('key')).toBeUndefined()
  })

  it('normalizes coordinate and variable cache keys', () => {
    expect(normalizedCacheKey(28.12345, 77.98765, ['pm10', 'pm2_5'])).toBe(
      normalizedCacheKey(28.12344, 77.98764, ['pm2_5', 'pm10']),
    )
  })
})
