import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import {
  createSustainableExplanationHandler,
  sustainableAlternativesRateLimit,
} from './sustainableAlternatives'
import type { SustainableExplanation } from '../ai/schemas/sustainableExplanationSchema'

const payload = {
  airQuality: {
    locationName: 'Delhi',
    latitude: 28.6,
    longitude: 77.2,
    country: 'India',
    timezone: 'UTC',
    retrievedAt: '2026-11-29T10:00:00.000Z',
    pollutants: {
      pm2_5: { value: 12, unit: 'µg/m³' },
      pm10: { value: null, unit: 'µg/m³' },
      nitrogenDioxide: { value: null, unit: 'µg/m³' },
      ozone: { value: null, unit: 'µg/m³' },
      carbonMonoxide: { value: null, unit: 'µg/m³' },
      sulphurDioxide: { value: null, unit: 'µg/m³' },
    },
    currentAqi: 40,
    category: 'Good',
    forecast: [],
    trend: 'stable',
    bestOutdoorWindow: null,
    worstOutdoorWindow: null,
    dataSource: 'Open-Meteo',
    isDemoData: false,
  },
  forecast: [],
  familyProfile: {
    consentAcknowledged: true,
    aiDataSharingAcknowledged: true,
    members: [
      {
        ageGroup: 'Adult 18–59',
        healthConditions: ['none'],
        spendsOutdoors: false,
        outdoorMinutes: 20,
      },
    ],
    routine: {
      commuteMode: 'car',
      commuteTime: '30 minutes',
      exercise: 'none',
      usualActivityTime: 'Morning',
      schoolOrOfficeTiming: '',
    },
    home: {
      purifierAvailable: 'no',
      purifierLocation: 'none',
      cookingFuel: 'LPG',
      kitchenExhaust: 'yes',
      ventilation: 'limited ventilation',
      smokeExposure: 'no',
      budget: 'low cost',
    },
    preferences: { language: 'English', alternatives: ['none'] },
  },
  riskOutput: { level: 'low', score: 10, factors: [], precautions: [] },
  recommendations: [
    {
      id: 'transit',
      title: 'Public transport',
      action: 'Use transit if available.',
      whyItHelps: 'Shared travel may reduce per-person emissions.',
      bestTimeWindow: 'For the planned commute.',
      tradeoffs: 'Service and occupancy vary.',
      exposureImpact: 'similar',
      emissionImpact: 'lower',
      estimatedCO2SavedKg: 1.2,
    },
  ],
}

function responseDouble() {
  let status = 200
  let body: unknown
  return {
    response: {
      status(code: number) {
        status = code
        return this
      },
      json(value: unknown) {
        body = value
        return this
      },
    } as unknown as Response,
    status: () => status,
    body: () => body as Record<string, unknown> | undefined,
  }
}

describe('sustainable explanation route', () => {
  it('rejects malformed or duplicate recommendations before calling the generator', async () => {
    const generate = vi.fn()
    const handler = createSustainableExplanationHandler(generate)
    const malformed = responseDouble()
    await handler(
      { body: { ...payload, recommendations: [] } } as Request,
      malformed.response,
    )
    expect(malformed.status()).toBe(400)
    expect(generate).not.toHaveBeenCalled()

    const duplicate = responseDouble()
    await handler(
      {
        body: {
          ...payload,
          recommendations: [
            payload.recommendations[0],
            payload.recommendations[0],
          ],
        },
      } as Request,
      duplicate.response,
    )
    expect(duplicate.status()).toBe(400)
    expect(generate).not.toHaveBeenCalled()
  })

  it('keeps the deterministic plan available when Gemini is unavailable', async () => {
    const handler = createSustainableExplanationHandler(async () => ({
      explanations: null,
      error: 'Gemini is not configured on the server.',
    }))
    const result = responseDouble()
    await handler({ body: payload } as Request, result.response)
    expect(result.body()).toMatchObject({
      explanations: [],
      isFallback: true,
      message: 'Gemini is not configured on the server.',
    })
  })

  it('returns only validated explanations matching the requested recommendation IDs', async () => {
    const explanations: SustainableExplanation[] = [
      {
        id: 'transit',
        explanation:
          'Shared travel may reduce per-person emissions depending on occupancy and service.',
      },
    ]
    const handler = createSustainableExplanationHandler(async () => ({
      explanations,
    }))
    const result = responseDouble()
    await handler({ body: payload } as Request, result.response)
    expect(result.body()).toEqual({ explanations, isFallback: false })
  })

  it('falls back when the model includes unsupported claims or omits requested IDs', async () => {
    const handler = createSustainableExplanationHandler(async () => ({
      explanations: [
        { id: 'transit', explanation: 'This will prevent illness.' },
      ],
    }))
    const result = responseDouble()
    await handler({ body: payload } as Request, result.response)
    expect(result.body()).toMatchObject({ explanations: [], isFallback: true })

    const omitted = createSustainableExplanationHandler(async () => ({
      explanations: [{ id: 'other', explanation: 'A plain explanation.' }],
    }))
    const omittedResult = responseDouble()
    await omitted({ body: payload } as Request, omittedResult.response)
    expect(omittedResult.body()).toMatchObject({
      explanations: [],
      isFallback: true,
    })
  })

  it('rate-limits repeated explanation requests', () => {
    let status = 200
    let retryAfter = ''
    const response = {
      setHeader(_name: string, value: string) {
        retryAfter = value
      },
      status(code: number) {
        status = code
        return this
      },
      json() {
        return this
      },
    } as unknown as Response
    const ip = `sustainable-test-${Date.now()}-${Math.random()}`
    let nextCalls = 0
    for (let index = 0; index < 9; index += 1) {
      sustainableAlternativesRateLimit({ ip } as Request, response, () => {
        nextCalls += 1
      })
    }
    expect(nextCalls).toBe(8)
    expect(status).toBe(429)
    expect(retryAfter).not.toBe('')
  })

  it('handles generator exceptions gracefully', async () => {
    const handler = createSustainableExplanationHandler(async () => {
      throw new Error('Timeout')
    })
    const result = responseDouble()
    await handler({ body: payload } as Request, result.response)
    expect(result.body()).toMatchObject({
      explanations: [],
      isFallback: true,
      message: 'AI explanations are unavailable; rule-based recommendations remain available.',
    })
  })
})
