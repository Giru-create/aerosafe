import 'dotenv/config'
import express from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { chatHandler, chatRateLimit } from './routes/chat'
import { dailyPlanHandler, planRateLimit } from './routes/dailyPlan'
import { indoorCoachHandler, indoorCoachRateLimit } from './routes/indoorCoach'
import {
  sustainableAlternativesRateLimit,
  sustainableExplanationHandler,
} from './routes/sustainableAlternatives'

const app = express()
app.disable('x-powered-by')

const isProduction = process.env.NODE_ENV === 'production'
const allowedOrigins = new Set(
  [
    process.env.APP_ORIGIN,
    ...(!isProduction
      ? ['http://localhost:5173', 'http://127.0.0.1:5173']
      : []),
  ].filter((origin): origin is string => Boolean(origin)),
)

const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0)
if (!Number.isInteger(trustedProxyHops) || trustedProxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer')
}
if (trustedProxyHops > 0) app.set('trust proxy', trustedProxyHops)

app.use((_request, response, next) => {
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://geocoding-api.open-meteo.com https://air-quality-api.open-meteo.com https://api.open-meteo.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  )
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.setHeader('X-Frame-Options', 'DENY')
  response.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self)',
  )
  next()
})

app.use('/api', (request, response, next) => {
  const origin = request.get('origin')
  if (origin && !allowedOrigins.has(origin)) {
    response.status(403).json({ error: 'This origin is not allowed.' })
    return
  }

  if (origin) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
  }
  if (request.method === 'OPTIONS') {
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    response.status(204).end()
    return
  }
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST, OPTIONS')
    response.status(405).json({ error: 'Method not allowed.' })
    return
  }
  next()
})

app.use(express.json({ limit: '200kb', strict: true }))
app.post('/api/daily-plan', planRateLimit, dailyPlanHandler)
app.post('/api/chat', chatRateLimit, chatHandler)
app.post('/api/indoor-coach/explain', indoorCoachRateLimit, indoorCoachHandler)
app.post(
  '/api/sustainable-alternatives/explain',
  sustainableAlternativesRateLimit,
  sustainableExplanationHandler,
)
app.use(
  (
    error: unknown,
    _request: express.Request,
    response: express.Response,
    next: express.NextFunction,
  ) => {
    void next
    const status =
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.too.large'
        ? 413
        : 400
    response.status(status).json({
      error:
        status === 413
          ? 'Request is too large. Please reduce the data and try again.'
          : 'Request could not be read. Please check the submitted data and try again.',
    })
  },
)
app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'API route not found.' })
})

const distDirectory = path.resolve(process.cwd(), 'dist')
if (existsSync(distDirectory)) {
  app.use(express.static(distDirectory))
  app.use((request, response, next) => {
    if (request.method !== 'GET' || request.path.startsWith('/api/')) {
      next()
      return
    }
    response.sendFile(path.join(distDirectory, 'index.html'))
  })
}

export default app
