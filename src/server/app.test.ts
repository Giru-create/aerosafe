import { describe, expect, it } from 'vitest'
import request from 'supertest'
import app from './app'

describe('AeroSafe app', () => {
  it('handles health, not-found and unsupported methods', async () => {
    const health = await request(app).get('/api/health')
    expect(health.status).toBe(405)
    const missing = await request(app).post('/api/missing').send({})
    expect(missing.status).toBe(404)
    expect(health.headers['x-content-type-options']).toBe('nosniff')
    expect(health.headers['x-frame-options']).toBe('DENY')
  })

  it('rejects disallowed origins and allows options', async () => {
    expect((await request(app).post('/api/chat').set('Origin', 'https://evil.example').send({})).status).toBe(403)
    const options = await request(app).options('/api/chat').set('Origin', 'http://localhost:5173')
    expect(options.status).toBe(204)
  })

  it('rejects oversized bodies', async () => {
    const response = await request(app).post('/api/chat').set('Content-Type', 'application/json').send({ data: 'x'.repeat(210000) })
    expect([413, 400]).toContain(response.status)
  })

  it('returns 405 for unsupported API methods', async () => {
    expect((await request(app).get('/api/chat')).status).toBe(405)
  })
})
