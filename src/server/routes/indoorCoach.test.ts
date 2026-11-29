import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { createIndoorCoachHandler } from './indoorCoach'
import type { IndoorExplanation } from '../ai/schemas/indoorExplanationSchema'

const payload = {
  airQuality: {
    locationName: 'Delhi',
    latitude: 28.6,
    longitude: 77.2,
    country: 'India',
    timezone: 'Asia/Kolkata',
    retrievedAt: '2026-11-29T10:00:00.000Z',
    pollutants: {
      pm2_5: { value: 30, unit: 'µg/m³' },
      pm10: { value: 40, unit: 'µg/m³' },
      nitrogenDioxide: { value: 20, unit: 'µg/m³' },
      ozone: { value: 30, unit: 'µg/m³' },
      carbonMonoxide: { value: 300, unit: 'µg/m³' },
      sulphurDioxide: { value: 5, unit: 'µg/m³' },
    },
    currentAqi: 50,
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
        outdoorMinutes: 30,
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
      purifierAvailable: 'yes',
      purifierLocation: 'bedroom',
      cookingFuel: 'LPG',
      kitchenExhaust: 'yes',
      ventilation: 'open windows',
      smokeExposure: 'no',
      budget: 'low cost',
    },
    preferences: { language: 'English', alternatives: ['none'] },
  },
  riskOutput: {
    level: 'moderate',
    score: 40,
    factors: ['PM2.5 is elevated'],
    precautions: ['Check local advisories'],
  },
  recommendations: [
    {
      id: 'purifier',
      title: 'Run the purifier',
      action: 'Use the purifier in the bedroom according to its instructions.',
      whyItHelps: 'It may reduce airborne particles in that room.',
    },
  ],
}

function createResponse() {
  let statusCode = 200
  let body: unknown
  const response = {
    status(code: number) {
      statusCode = code
      return this
    },
    json(value: unknown) {
      body = value
      return this
    },
  }
  return {
    response: response as unknown as Response,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown> | undefined,
  }
}

describe('indoor coach explanation route', () => {
  it('validates input and does not invoke Gemini for malformed requests', async () => {
    const generate = vi.fn()
    const handler = createIndoorCoachHandler(generate)
    const result = createResponse()

    await handler(
      { body: { ...payload, recommendations: [] } } as Request,
      result.response,
    )

    expect(result.getStatus()).toBe(400)
    expect(generate).not.toHaveBeenCalled()
  })

  it('keeps deterministic guidance available when Gemini is unavailable', async () => {
    const handler = createIndoorCoachHandler(async () => ({
      explanations: null,
      error: 'Gemini is not configured on the server.',
    }))
    const result = createResponse()

    await handler({ body: payload } as Request, result.response)

    expect(result.getStatus()).toBe(200)
    expect(result.getBody()).toMatchObject({
      explanations: [],
      isFallback: true,
      message: 'Gemini is not configured on the server.',
    })
  })

  it('returns only validated explanations for the selected recommendation IDs', async () => {
    const explanations: IndoorExplanation[] = [
      {
        id: 'purifier',
        explanation:
          'Following the device instructions may help filter particles in that room.',
      },
    ]
    const handler = createIndoorCoachHandler(async () => ({ explanations }))
    const result = createResponse()

    await handler({ body: payload } as Request, result.response)

    expect(result.getBody()).toEqual({
      explanations,
      isFallback: false,
    })
  })

  it('rejects duplicate recommendation IDs before invoking Gemini', async () => {
    const generate = vi.fn()
    const handler = createIndoorCoachHandler(generate)
    const result = createResponse()
    const duplicatePayload = {
      ...payload,
      recommendations: [
        payload.recommendations[0],
        { ...payload.recommendations[0], title: 'Duplicate' },
      ],
    }

    await handler({ body: duplicatePayload } as Request, result.response)

    expect(result.getStatus()).toBe(400)
    expect(generate).not.toHaveBeenCalled()
  })

  it('handles generator exceptions, invalid explanation schemas, and missing IDs', async () => {
    // 1) Exception thrown by generator
    const throwingHandler = createIndoorCoachHandler(async () => {
      throw new Error('Timeout')
    })
    const res1 = createResponse()
    await throwingHandler({ body: payload } as Request, res1.response)
    expect(res1.getBody()).toMatchObject({ isFallback: true })

    // 2) Schema-invalid explanation (empty explanation)
    const invalidSchemaHandler = createIndoorCoachHandler(async () => ({
      explanations: [{ id: 'purifier', explanation: '' }],
    }))
    const res2 = createResponse()
    await invalidSchemaHandler({ body: payload } as Request, res2.response)
    expect(res2.getBody()).toMatchObject({
      isFallback: true,
      message: 'AI explanations were invalid; rule-based guidance remains available.',
    })

    // 3) Missing ID in explanation output
    const missingIdHandler = createIndoorCoachHandler(async () => ({
      explanations: [{ id: 'wrong-id', explanation: 'Valid text' }],
    }))
    const res3 = createResponse()
    await missingIdHandler({ body: payload } as Request, res3.response)
    expect(res3.getBody()).toMatchObject({
      isFallback: true,
      message: 'AI explanations did not match the recommendations; rule-based guidance remains available.',
    })
  })
})
