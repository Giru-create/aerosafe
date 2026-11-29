import { describe, expect, it, vi } from 'vitest'
import { fetchDailyPlan, type PlanRequestContext } from './dailyPlan'

const context = {
  language: 'English',
  location: { name: 'Delhi', country: 'India', latitude: 28.6, longitude: 77.2, timezone: 'UTC' },
  currentDateTime: '2026-11-29T10:00:00.000Z',
  airQuality: {} as PlanRequestContext['airQuality'],
  forecast: [],
  familyProfile: { version: 1, consentAcknowledged: true, aiDataSharingAcknowledged: true, members: [], routine: { commuteMode: 'car', commuteTime: '', exercise: 'none', usualActivityTime: '', schoolOrOfficeTiming: '' }, home: { purifierAvailable: 'no', purifierLocation: 'none', cookingFuel: 'LPG', kitchenExhaust: 'no', ventilation: 'limited ventilation', smokeExposure: 'no', budget: 'low cost' }, preferences: { language: 'English', alternatives: ['none'] }, updatedAt: '' },
} satisfies PlanRequestContext

describe('daily plan service', () => {
  it('throws server and malformed-response errors', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Busy' }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ nope: true }), { status: 200 })))
    await expect(fetchDailyPlan(context)).rejects.toThrow('Busy')
    await expect(fetchDailyPlan(context)).rejects.toThrow('invalid plan')
  })

  it('uses the fallback generic error for non-JSON failures', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bad', { status: 500, headers: { 'Content-Type': 'text/plain' } })))
    await expect(fetchDailyPlan(context)).rejects.toThrow('daily plan could not be generated')
  })
})
