import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import { createFallbackPlan } from './fallbackPlanner'

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.61,
  longitude: 77.2,
  country: 'India',
  timezone: 'Asia/Kolkata',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 80, unit: 'µg/m³' },
    pm10: { value: 120, unit: 'µg/m³' },
    nitrogenDioxide: { value: 40, unit: 'µg/m³' },
    ozone: { value: 30, unit: 'µg/m³' },
    carbonMonoxide: { value: 400, unit: 'µg/m³' },
    sulphurDioxide: { value: 10, unit: 'µg/m³' },
  },
  currentAqi: 180,
  category: 'Unhealthy',
  forecast: [],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [
    {
      id: '1',
      name: 'Sam',
      ageGroup: 'Child 5–12',
      healthConditions: ['asthma'],
      spendsOutdoors: true,
      outdoorMinutes: 90,
    },
  ],
  routine: {
    commuteMode: 'walking',
    commuteTime: '30 minutes',
    exercise: 'walking',
    usualActivityTime: 'Morning',
    schoolOrOfficeTiming: '8 AM',
  },
  home: {
    purifierAvailable: 'no',
    purifierLocation: 'none',
    cookingFuel: 'LPG',
    kitchenExhaust: 'yes',
    ventilation: 'open windows',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['public transport'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

describe('fallback daily planner', () => {
  it('creates a useful labeled fallback plan', () => {
    const risk: RiskAssessment = {
      level: 'high',
      score: 72,
      factors: ['Elevated PM2.5'],
      precautions: [],
      highestRiskMember: profile.members[0]!,
      explanation: 'Test',
    }
    const plan = createFallbackPlan(snapshot, profile, risk)
    expect(plan.isFallback).toBe(true)
    expect(plan.dailySchedule.length).toBeGreaterThan(0)
    expect(plan.healthWarnings.join(' ')).toContain('medical advice')
  })
  it('handles missing snapshot and profile', () => {
    const risk: RiskAssessment = {
      level: 'low',
      score: 0,
      factors: [],
      precautions: [],
      highestRiskMember: null,
      explanation: 'Test',
    }
    const plan = createFallbackPlan(null, null, risk)
    expect(plan.isFallback).toBe(true)
    expect(plan.dataLimitations.join(' ')).toContain('Missing')
  })

  it('does not recommend outdoor exercise during hazardous conditions', () => {
    const hazardous = {
      ...snapshot,
      category: 'Hazardous' as const,
      currentAqi: 320,
    }
    const risk: RiskAssessment = {
      level: 'very high',
      score: 90,
      factors: [],
      precautions: [],
      highestRiskMember: profile.members[0]!,
      explanation: 'Test',
    }
    const plan = createFallbackPlan(hazardous, profile, risk)
    expect(
      plan.dailySchedule.find((item) => item.category === 'exercise')
        ?.recommendedAction,
    ).toContain('Avoid strenuous outdoor exercise')
  })
})
