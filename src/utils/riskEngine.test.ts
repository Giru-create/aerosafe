import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile, HouseholdMember } from '../types/profile'
import { assessFamilyRisk, getRiskLevel } from './riskEngine'

const member = (overrides: Partial<HouseholdMember> = {}): HouseholdMember => ({
  id: '1',
  name: 'Sam',
  ageGroup: 'Adult 18–59',
  healthConditions: ['none'],
  spendsOutdoors: false,
  outdoorMinutes: 30,
  ...overrides,
})

const profile = (overrides: Partial<FamilyProfile> = {}): FamilyProfile => ({
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [member()],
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
  ...overrides,
})

function snapshot(
  overrides: Partial<AirQualitySnapshot> = {},
): AirQualitySnapshot {
  return {
    locationName: 'Delhi',
    latitude: 28,
    longitude: 77,
    country: 'India',
    timezone: 'Asia/Kolkata',
    retrievedAt: '2026-11-29T10:00:00.000Z',
    pollutants: {
      pm2_5: { value: 20, unit: 'µg/m³' },
      pm10: { value: 30, unit: 'µg/m³' },
      nitrogenDioxide: { value: 20, unit: 'µg/m³' },
      ozone: { value: 20, unit: 'µg/m³' },
      carbonMonoxide: { value: 300, unit: 'µg/m³' },
      sulphurDioxide: { value: 5, unit: 'µg/m³' },
    },
    currentAqi: 40,
    category: 'Good',
    forecast: [],
    trend: 'stable',
    bestOutdoorWindow: null,
    worstOutdoorWindow: null,
    dataSource: 'Open-Meteo',
    isDemoData: false,
    ...overrides,
  }
}

describe('risk engine', () => {
  it('uses explicit risk thresholds', () => {
    expect(getRiskLevel(10)).toBe('low')
    expect(getRiskLevel(30)).toBe('moderate')
    expect(getRiskLevel(50)).toBe('high')
    expect(getRiskLevel(75)).toBe('very high')
  })

  it('adds high PM2.5 and household vulnerability factors', () => {
    const result = assessFamilyRisk(
      snapshot({
        pollutants: {
          ...snapshot().pollutants,
          pm2_5: { value: 80, unit: 'µg/m³' },
        },
      }),
      profile({
        members: [
          member({
            ageGroup: 'Child under 5',
            healthConditions: ['asthma'],
            outdoorMinutes: 180,
          }),
        ],
        home: {
          ...profile().home,
          purifierAvailable: 'no',
          cookingFuel: 'wood',
          smokeExposure: 'yes',
        },
      }),
    )
    expect(result.score).toBeGreaterThan(70)
    expect(result.level).toBe('very high')
    expect(result.factors.join(' ')).toContain('PM2.5')
    expect(result.factors.join(' ')).toContain('purifier')
  })

  it('covers elderly, pregnancy, COPD, lung, heart, outdoor, and commute risks', () => {
    const result = assessFamilyRisk(
      snapshot({ currentAqi: 180 }),
      profile({
        members: [
          member({
            ageGroup: 'Older adult 60+',
            healthConditions: [
              'pregnancy',
              'COPD',
              'other lung condition',
              'heart disease',
            ],
            outdoorMinutes: 120,
          }),
        ],
        routine: {
          ...profile().routine,
          commuteMode: 'cycling',
          exercise: 'running',
        },
      }),
    )
    expect(result.highestRiskMember?.name).toBe('Sam')
    expect(result.factors.join(' ')).toContain('cycling')
  })

  it('reduces risk for no exposure and work from home', () => {
    const result = assessFamilyRisk(
      snapshot(),
      profile({
        members: [member({ outdoorMinutes: 10 })],
        routine: { ...profile().routine, commuteMode: 'work from home' },
      }),
    )
    expect(result.score).toBeLessThan(25)
  })

  it('handles missing data and demo data cautiously', () => {
    const missing = assessFamilyRisk(null, profile())
    expect(missing.factors.length).toBeGreaterThan(0)
    const demo = assessFamilyRisk(snapshot({ isDemoData: true }), profile())
    expect(demo.precautions.join(' ')).toContain('demo')
  })

  it('handles an empty profile', () => {
    const result = assessFamilyRisk(snapshot(), profile({ members: [] }))
    expect(result.score).toBe(0)
    expect(result.highestRiskMember).toBeNull()
  })
})
