import { describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { createRateLimiter } from '../rateLimit'
import { dailyPlanHandler, planContextSchema } from './dailyPlan'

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
})
