import type { NextFunction, Request, Response } from 'express'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRateLimiter } from './rateLimit'

afterEach(() => vi.unstubAllEnvs())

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
})
