import type { NextFunction, Request, Response } from 'express'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient } from 'redis'
import { createRateLimiter, resetRateLimiterState } from './rateLimit'

vi.mock('redis', () => ({
  createClient: vi.fn(),
}))

afterEach(() => {
  resetRateLimiterState()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

function fakeResponse() {
  return {
    json: vi.fn(),
    setHeader: vi.fn(),
    status: vi.fn().mockReturnThis(),
  } as unknown as Response
}

describe('shared rate-limit policy', () => {
  it('limits requests per client IP in local development', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('REDIS_URL', '')
    const limiter = createRateLimiter(1, 60_000, new Map())
    const request = { ip: `rate-limit-${crypto.randomUUID()}` } as Request
    const response = fakeResponse()
    const next = vi.fn() as NextFunction

    limiter(request, response, next)
    limiter(request, response, next)

    expect(next).toHaveBeenCalledOnce()
    expect(response.status).toHaveBeenCalledWith(429)
  })

  it('fails closed in production when shared Redis is not configured', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('REDIS_URL', '')
    const limiter = createRateLimiter(20, 60_000, new Map())
    const response = fakeResponse()
    const next = vi.fn() as NextFunction

    limiter({ ip: 'production-client' } as Request, response, next)

    expect(next).not.toHaveBeenCalled()
    expect(response.status).toHaveBeenCalledWith(503)
    expect(response.json).toHaveBeenCalledWith({
      error: 'Request limiting is temporarily unavailable.',
    })
  })

  it('increments a development bucket, resets expired buckets, and handles missing IPs', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('REDIS_URL', '')
    vi.useFakeTimers()
    const now = new Date('2026-11-29T12:00:00.000Z')
    vi.setSystemTime(now)
    const buckets = new Map<string, { count: number; resetAt: number }>()
    const limiter = createRateLimiter(2, 60_000, buckets)
    const response = fakeResponse()
    const next = vi.fn() as NextFunction

    limiter({ ip: undefined } as Request, response, next)
    limiter({ ip: undefined } as Request, response, next)
    expect(next).toHaveBeenCalledTimes(2)
    expect(buckets.get('unknown')?.count).toBe(2)

    limiter({ ip: undefined } as Request, response, next)
    expect(response.status).toHaveBeenCalledWith(429)
    vi.setSystemTime(new Date(now.getTime() + 60_000))
    limiter({ ip: undefined } as Request, response, next)
    expect(next).toHaveBeenCalledTimes(3)
    expect(buckets.get('unknown')?.count).toBe(1)
    vi.useRealTimers()
  })

  describe('Redis shared rate limiter', () => {
    function setupRedisMock({
      connectRejects = false,
      count = 1,
      isUnderLimit = true,
      ttl = 5000,
    } = {}) {
      let errorHandler: (() => void) | undefined
      const multi = {
        zRemRangeByScore: vi.fn().mockReturnThis(),
        zAdd: vi.fn().mockReturnThis(),
        zRemRangeByRank: vi.fn().mockReturnThis(),
        zCard: vi.fn().mockReturnThis(),
        zScore: vi.fn().mockReturnThis(),
        pExpire: vi.fn().mockReturnThis(),
        exec: vi.fn().mockResolvedValue([
          0,
          1,
          0,
          count,
          isUnderLimit ? 12345 : null,
          1,
        ]),
      }

      const client = {
        connect: connectRejects
          ? vi.fn().mockRejectedValue(new Error('Connection failed'))
          : vi.fn().mockResolvedValue(undefined),
        on: vi.fn((event: string, handler: () => void) => {
          if (event === 'error') errorHandler = handler
        }),
        multi: vi.fn().mockReturnValue(multi),
        pTTL: vi.fn().mockResolvedValue(ttl),
      }

      vi.mocked(createClient).mockReturnValue(client as unknown as ReturnType<typeof createClient>)

      return {
        client,
        multi,
        triggerError: () => errorHandler?.(),
      }
    }

    it('allows request when within limit in Redis', async () => {
      vi.stubEnv('REDIS_URL', 'redis://localhost:6379')
      const { triggerError } = setupRedisMock({ count: 1, isUnderLimit: true })
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const limiter = createRateLimiter(5, 60_000, new Map())
      const request = { ip: '1.2.3.4' } as Request
      const response = fakeResponse()
      const next = vi.fn() as NextFunction

      limiter(request, response, next)
      // Also trigger client error to cover line 13
      triggerError()
      expect(consoleSpy).toHaveBeenCalledWith('Shared rate limiter Redis connection error')

      await vi.waitFor(() => {
        expect(next).toHaveBeenCalledOnce()
      })
      consoleSpy.mockRestore()
    })

    it('rejects with 429 when rate limit exceeded in Redis', async () => {
      vi.stubEnv('REDIS_URL', 'redis://localhost:6379')
      setupRedisMock({ count: 5, isUnderLimit: false, ttl: 4500 })

      const limiter = createRateLimiter(5, 60_000, new Map())
      const request = {} as Request // missing ip -> fallback to 'unknown'
      const response = fakeResponse()
      const next = vi.fn() as NextFunction

      limiter(request, response, next)

      await vi.waitFor(() => {
        expect(response.status).toHaveBeenCalledWith(429)
        expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '5')
        expect(response.json).toHaveBeenCalledWith({
          error: 'Too many requests. Please wait before trying again.',
        })
      })
    })

    it('returns 503 when Redis count is invalid', async () => {
      vi.stubEnv('REDIS_URL', 'redis://localhost:6379')
      setupRedisMock({ count: 0 })
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const limiter = createRateLimiter(5, 60_000, new Map())
      const request = { ip: '127.0.0.1' } as Request
      const response = fakeResponse()
      const next = vi.fn() as NextFunction

      limiter(request, response, next)

      await vi.waitFor(() => {
        expect(response.status).toHaveBeenCalledWith(503)
      })
      consoleSpy.mockRestore()
    })

    it('returns 503 and clears state when Redis connection fails', async () => {
      vi.stubEnv('REDIS_URL', 'redis://localhost:6379')
      setupRedisMock({ connectRejects: true })
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

      const limiter = createRateLimiter(5, 60_000, new Map())
      const request = { ip: '127.0.0.1' } as Request
      const response = fakeResponse()
      const next = vi.fn() as NextFunction

      limiter(request, response, next)

      await vi.waitFor(() => {
        expect(response.status).toHaveBeenCalledWith(503)
        expect(response.json).toHaveBeenCalledWith({
          error: 'Request limiting is temporarily unavailable.',
        })
      })
      consoleSpy.mockRestore()
    })
  })
})
