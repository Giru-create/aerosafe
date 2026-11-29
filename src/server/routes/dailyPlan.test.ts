import { describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { createRateLimiter } from '../rateLimit'
import { dailyPlanHandler, planContextSchema } from './dailyPlan'
import * as geminiClient from '../ai/geminiClient'
import type { DailyPlan } from '../ai/schemas/dailyPlanSchema'

const generatedPlan: DailyPlan = {
  riskLevel: 'moderate',
  headline: 'Keep outdoor time flexible.',
  planGeneratedAt: '2026-11-29T10:00:00.000Z',
  dataSource: ['live'],
  dailySchedule: [{
    time: '6 PM',
    activity: 'Exercise',
    recommendedAction: 'Consider a short walk.',
    reason: 'The forecast is lower.',
    estimatedImpact: 'May reduce exposure.',
    confidence: 'medium',
    category: 'exercise',
  }],
  indoorActions: [],
  sustainableAlternatives: [],
  healthWarnings: ['Follow local advisories.'],
  dataLimitations: ['Forecasts can change.'],
  confidenceScore: 70,
  isFallback: false,
}

const validProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [
    {
      id: 'm1',
      name: 'Sam',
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
  updatedAt: '2026-11-29T10:00:00.000Z',
}
const validAir = {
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
}

describe('daily plan server route', () => {
  it('rejects malformed plan context', () => {
    expect(planContextSchema.safeParse({ location: null }).success).toBe(false)
  })

  it('uses the deterministic fallback when the server key is missing', async () => {
    const previousKey = process.env.GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY
    const request = {
      body: {
        location: {
          name: 'Delhi',
          country: 'India',
          latitude: 28.6,
          longitude: 77.2,
          timezone: 'Asia/Kolkata',
        },
        currentDateTime: '2026-11-29T10:00:00.000Z',
        airQuality: validAir,
        forecast: [],
        familyProfile: validProfile,
      },
    } as Request
    const response = { json: vi.fn() } as unknown as Response
    dailyPlanHandler(request, response)
    await vi.waitFor(() => expect(response.json).toHaveBeenCalledOnce())
    const plan = vi.mocked(response.json).mock.calls[0]?.[0] as {
      isFallback: boolean
      healthWarnings: string[]
    }
    expect(plan.isFallback).toBe(true)
    expect(plan.healthWarnings.join(' ')).toContain('medical advice')
    if (previousKey !== undefined) process.env.GEMINI_API_KEY = previousKey
  })

  it('accepts a complete plan context shape', () => {
    expect(
      planContextSchema.safeParse({
        location: {
          name: 'Delhi',
          country: 'India',
          latitude: 28.6,
          longitude: 77.2,
          timezone: 'Asia/Kolkata',
        },
        currentDateTime: '2026-11-29T10:00:00.000Z',
        airQuality: validAir,
        forecast: [],
        familyProfile: validProfile,
        riskAssessment: {},
      }).success,
    ).toBe(true)
  })

  it('rejects profile fields without sharing consent', () => {
    expect(
      planContextSchema.safeParse({
        location: {
          name: 'Delhi',
          country: 'India',
          latitude: 28.6,
          longitude: 77.2,
          timezone: 'Asia/Kolkata',
        },
        currentDateTime: '2026-11-29T10:00:00.000Z',
        airQuality: validAir,
        forecast: [],
        familyProfile: { ...validProfile, aiDataSharingAcknowledged: false },
      }).success,
    ).toBe(false)
  })

  it('rate limits repeated requests', () => {
    const buckets = new Map<string, { count: number; resetAt: number }>()
    const limiter = createRateLimiter(1, 60000, buckets)
    const request = { ip: '127.0.0.1' } as Request
    const response = {
      setHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response
    const next = vi.fn() as NextFunction
    limiter(request, response, next)
    limiter(request, response, next)
    expect(next).toHaveBeenCalledTimes(1)
    expect(response.status).toHaveBeenCalledWith(429)
  })

  it('accepts a validated Gemini plan and enforces the high-exposure outdoor rule', async () => {
    const generate = vi.spyOn(geminiClient, 'generateDailyPlan').mockResolvedValue({ plan: generatedPlan })
    const hazardousAir = {
      ...validAir,
      currentAqi: 180,
      category: 'Unhealthy' as const,
      pollutants: { ...validAir.pollutants, pm2_5: { value: 80, unit: 'µg/m³' } },
    }
    const response = { json: vi.fn() } as unknown as Response
    dailyPlanHandler({
      body: {
        language: 'Hindi',
        location: { name: 'Delhi', country: 'India', latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata' },
        currentDateTime: '2026-11-29T10:00:00.000Z',
        airQuality: hazardousAir,
        forecast: [],
        familyProfile: validProfile,
      },
    } as Request, response)
    await vi.waitFor(() => expect(response.json).toHaveBeenCalledOnce())
    const result = vi.mocked(response.json).mock.calls[0]?.[0] as typeof generatedPlan
    expect(result.dataSource).toContain('live')
    expect(result.dailySchedule[0]?.recommendedAction).toContain('avoid strenuous outdoor exercise')
    expect(result.healthWarnings.join(' ')).toContain('not medical advice')
    expect(generate).toHaveBeenCalledOnce()
    generate.mockRestore()
  })

  it('falls back for a null or schema-invalid Gemini plan and for rejected generation', async () => {
    const generate = vi.spyOn(geminiClient, 'generateDailyPlan')
    const body = {
      location: { name: 'Delhi', country: 'India', latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata' },
      currentDateTime: '2026-11-29T10:00:00.000Z',
      airQuality: validAir,
      forecast: [],
      familyProfile: validProfile,
    }
    for (const result of [{ plan: null }, { plan: { headline: 'invalid' } }]) {
      generate.mockResolvedValueOnce(result as Awaited<ReturnType<typeof geminiClient.generateDailyPlan>>)
      const response = { json: vi.fn() } as unknown as Response
      dailyPlanHandler({ body } as Request, response)
      await vi.waitFor(() => expect(response.json).toHaveBeenCalledOnce())
      expect(vi.mocked(response.json).mock.calls[0]?.[0]).toMatchObject({ isFallback: true })
    }
    generate.mockRejectedValueOnce(new Error('Gemini timeout'))
    const response = { json: vi.fn() } as unknown as Response
    dailyPlanHandler({ body } as Request, response)
    await vi.waitFor(() => expect(response.json).toHaveBeenCalledOnce())
    expect(vi.mocked(response.json).mock.calls[0]?.[0]).toMatchObject({ isFallback: true })
    generate.mockRestore()
  })

  it('responds with status 400 when request body fails schema validation', () => {
    const response = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response

    dailyPlanHandler({ body: { invalid: true } } as Request, response)

    expect(response.status).toHaveBeenCalledWith(400)
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.stringContaining('Invalid plan context'),
      }),
    )
  })

  it('handles demo data, null pollutants, and non-exercise schedule items in plan generation', async () => {
    const mixedSchedulePlan: DailyPlan = {
      ...generatedPlan,
      dailySchedule: [
        {
          time: '8 AM',
          activity: 'Commute',
          recommendedAction: 'Take the bus.',
          reason: 'Bus has lower emissions.',
          estimatedImpact: 'Reduces commute footprint.',
          confidence: 'high',
          category: 'commute',
        },
        {
          time: '6 PM',
          activity: 'Jog',
          recommendedAction: 'Run outdoors.',
          reason: 'Evening time.',
          estimatedImpact: 'Cardio.',
          confidence: 'medium',
          category: 'exercise',
        },
      ],
    }
    const generate = vi.spyOn(geminiClient, 'generateDailyPlan').mockResolvedValue({ plan: mixedSchedulePlan })

    // Demo data with pm2_5 null but high currentAqi
    const demoAir = {
      ...validAir,
      isDemoData: true,
      currentAqi: 160,
      pollutants: { ...validAir.pollutants, pm2_5: { value: null, unit: 'µg/m³' } },
    }
    const response = { json: vi.fn() } as unknown as Response

    dailyPlanHandler({
      body: {
        location: { name: 'Delhi', country: 'India', latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata' },
        currentDateTime: '2026-11-29T10:00:00.000Z',
        airQuality: demoAir,
        forecast: [],
        familyProfile: validProfile,
      },
    } as Request, response)

    await vi.waitFor(() => expect(response.json).toHaveBeenCalledOnce())
    const result = vi.mocked(response.json).mock.calls[0]?.[0] as typeof generatedPlan
    expect(result.dataSource).not.toContain('live')
    expect(result.dataLimitations.join(' ')).toContain('demo data')
    // Because demo data, highExposureThreshold is false -> exercise action not replaced
    expect(result.dailySchedule[1]?.recommendedAction).toBe('Run outdoors.')

    // Live data with AQI null, category Very Unhealthy, pm2_5 = 80
    generate.mockResolvedValueOnce({ plan: mixedSchedulePlan })
    const veryUnhealthyAir = {
      ...validAir,
      isDemoData: false,
      currentAqi: null,
      category: 'Very Unhealthy' as const,
      pollutants: { ...validAir.pollutants, pm2_5: { value: 80, unit: 'µg/m³' } },
    }
    const response2 = { json: vi.fn() } as unknown as Response
    dailyPlanHandler({
      body: {
        location: { name: 'Delhi', country: 'India', latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata' },
        currentDateTime: '2026-11-29T10:00:00.000Z',
        airQuality: veryUnhealthyAir,
        forecast: [],
        familyProfile: validProfile,
      },
    } as Request, response2)

    await vi.waitFor(() => expect(response2.json).toHaveBeenCalledOnce())
    const result2 = vi.mocked(response2.json).mock.calls[0]?.[0] as typeof generatedPlan
    // Commute item is preserved
    expect(result2.dailySchedule[0]?.recommendedAction).toBe('Take the bus.')
    // Exercise item is replaced with precautionary guidance
    expect(result2.dailySchedule[1]?.recommendedAction).toContain('avoid strenuous outdoor exercise')
    expect(result2.dailySchedule[1]?.reason).not.toContain('AQI')
    expect(result2.dailySchedule[1]?.reason).toContain('PM2.5 80')

    generate.mockRestore()
  })
})
