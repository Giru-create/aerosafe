import { createHash, randomUUID } from 'node:crypto'
import { createClient } from 'redis'
import type { NextFunction, Request, Response } from 'express'

type RateEntry = { count: number; resetAt: number }

function createRedisState(url: string) {
  const client = createClient({
    url,
    socket: { connectTimeout: 2_000, reconnectStrategy: false },
  })
  client.on('error', () => {
    console.error('Shared rate limiter Redis connection error')
  })
  return { client, connection: client.connect() }
}

let redisState: ReturnType<typeof createRedisState> | undefined

export function resetRateLimiterState(): void {
  redisState = undefined
}

function getRedisClient(url: string) {
  const state = redisState ?? (redisState = createRedisState(url))
  return state.connection
    .then(() => state.client)
    .catch((error: unknown) => {
      if (redisState === state) redisState = undefined
      throw error
    })
}

function rejectUnavailable(response: Response): void {
  response
    .status(503)
    .json({ error: 'Request limiting is temporarily unavailable.' })
}

/**
 * Creates a shared Redis-backed sliding-window limiter when REDIS_URL is configured.
 * Development may use the local fallback; production fails closed without Redis.
 */
export function createRateLimiter(
  limit: number,
  windowMs: number,
  buckets: Map<string, RateEntry>,
) {
  return (request: Request, response: Response, next: NextFunction) => {
    const redisUrl = process.env.REDIS_URL

    if (!redisUrl) {
      if (process.env.NODE_ENV === 'production') {
        rejectUnavailable(response)
        return
      }

      const key = request.ip || 'unknown'
      const now = Date.now()
      const entry = buckets.get(key)
      if (!entry || now >= entry.resetAt) {
        buckets.set(key, { count: 1, resetAt: now + windowMs })
        next()
        return
      }
      if (entry.count >= limit) {
        response.setHeader(
          'Retry-After',
          String(Math.ceil((entry.resetAt - now) / 1000)),
        )
        response.status(429).json({
          error: 'Too many requests. Please wait before trying again.',
        })
        return
      }
      entry.count += 1
      next()
      return
    }

    const ipHash = createHash('sha256')
      .update(request.ip || 'unknown')
      .digest('hex')
    const key = `aerosafe:rate:${limit}:${ipHash}`
    const activeState = redisState

    void getRedisClient(redisUrl)
      .then(async (client) => {
        const now = Date.now()
        const member = `${now}:${randomUUID()}`
        const results = await client
          .multi()
          .zRemRangeByScore(key, 0, now - windowMs)
          .zAdd(key, { score: now, value: member })
          .zRemRangeByRank(key, limit, -1)
          .zCard(key)
          .zScore(key, member)
          .pExpire(key, windowMs)
          .exec()
        const count = Number(results[3])
        if (!Number.isSafeInteger(count) || count < 1) {
          throw new Error('Invalid shared rate-limit count')
        }

        if (results[4] === null) {
          const ttl = await client.pTTL(key)
          response.setHeader(
            'Retry-After',
            String(Math.max(1, Math.ceil(ttl / 1000))),
          )
          response.status(429).json({
            error: 'Too many requests. Please wait before trying again.',
          })
          return
        }
        next()
      })
      .catch(() => {
        if (activeState && redisState === activeState) redisState = undefined
        console.error('Shared rate limiter request failed')
        rejectUnavailable(response)
      })
  }
}
