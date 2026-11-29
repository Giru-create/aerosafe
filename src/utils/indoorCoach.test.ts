import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot, ForecastPoint } from '../types/airQuality'
import type {
  FamilyProfile,
  HouseholdMember,
  RiskAssessment,
} from '../types/profile'
import { assessFamilyRisk } from './riskEngine'
import { createIndoorCoachPlan, isIndoorChecklistId } from './indoorCoach'

const member = (overrides: Partial<HouseholdMember> = {}): HouseholdMember => ({
  id: 'm1',
  name: 'Private name',
  ageGroup: 'Adult 18–59',
  healthConditions: ['none'],
  spendsOutdoors: false,
  outdoorMinutes: 20,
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

const point = (
  hour: number,
  pm25: number | null,
  usAqi: number | null = 40,
): ForecastPoint => ({
  time: `2026-11-29T${String(hour).padStart(2, '0')}:00`,
  pm2_5: pm25,
  pm10: null,
  nitrogenDioxide: null,
  ozone: null,
  carbonMonoxide: null,
  sulphurDioxide: null,
  europeanAqi: null,
  usAqi,
  temperature: null,
  relativeHumidity: null,
  windSpeed: null,
  weatherCode: null,
})

function snapshot(
  pm25 = 12,
  category: AirQualitySnapshot['category'] = 'Good',
): AirQualitySnapshot {
  return {
    locationName: 'Delhi',
    latitude: 28.6,
    longitude: 77.2,
    country: 'India',
    timezone: 'UTC',
    retrievedAt: '2026-11-29T10:00:00.000Z',
    pollutants: {
      pm2_5: { value: pm25, unit: 'µg/m³' },
      pm10: { value: 20, unit: 'µg/m³' },
      nitrogenDioxide: { value: 10, unit: 'µg/m³' },
      ozone: { value: 20, unit: 'µg/m³' },
      carbonMonoxide: { value: 300, unit: 'µg/m³' },
      sulphurDioxide: { value: 5, unit: 'µg/m³' },
    },
    currentAqi: 40,
    category,
    forecast: [],
    trend: 'stable',
    bestOutdoorWindow: null,
    worstOutdoorWindow: null,
    dataSource: 'Open-Meteo',
    isDemoData: false,
  }
}

function assessment(
  current: AirQualitySnapshot,
  household: FamilyProfile,
): RiskAssessment {
  return assessFamilyRisk(
    current,
    household,
    new Date('2026-11-29T10:00:00.000Z'),
  )
}

const planningTime = new Date('2026-11-29T10:00:00.000Z')

describe('indoor air coach recommendations', () => {
  it('calculates lower indoor planning risk for clean outdoor air and no indoor sources', () => {
    const current = snapshot(8)
    const household = profile()
    const plan = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, 8), point(11, 9)],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })

    expect(plan.overallIndoorRisk).toBe('low')
  })

  it('selects the lowest one-to-two-hour forecast window', () => {
    const current = snapshot()
    const household = profile()
    const plan = createIndoorCoachPlan({
      snapshot: current,
      forecast: [
        point(10, 25),
        point(11, 18),
        point(12, 9),
        point(13, 10),
        point(14, 28),
      ],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })

    expect(plan.safeVentilationWindow.start).toBe('2026-11-29T12:00')
    expect(plan.safeVentilationWindow.end).toBe('2026-11-29T14:00')
    expect(plan.safeVentilationWindow.pm2_5).toBe(9.5)
    expect(plan.safeVentilationWindow.recommendation).toContain(
      'Good time to ventilate briefly',
    )
  })

  it('does not recommend ventilation when every forecast period is poor', () => {
    const current = snapshot(80, 'Very Unhealthy')
    const household = profile()
    const plan = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, 80, 180), point(11, 90, 190), point(12, 75, 170)],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })

    expect(plan.safeVentilationWindow.start).toBeNull()
    expect(plan.safeVentilationWindow.recommendation).toContain(
      'Keep windows closed',
    )
    expect(plan.recommendations.map(({ id }) => id)).toContain(
      'keep-windows-closed',
    )
    expect(plan.overallIndoorRisk).toBe('very high')
  })

  it('uses AQI when PM2.5 is missing and reports unavailable data when both are missing', () => {
    const current = snapshot()
    const household = profile()
    const withAqi = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, null, 50), point(11, null, 45)],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })
    const withoutData = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, null, null), point(11, null, null)],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })

    expect(withAqi.safeVentilationWindow.start).not.toBeNull()
    expect(withoutData.safeVentilationWindow.start).toBeNull()
    expect(withoutData.confidenceScore).toBeLessThan(withAqi.confidenceScore)
  })

  it.each([
    ['Child under 5', ['none'], 'Child under 5'],
    ['Older adult 60+', ['none'], 'Older adult 60+'],
    ['Adult 18–59', ['pregnancy'], 'Pregnant household member'],
    ['Adult 18–59', ['asthma'], 'Member with asthma'],
    ['Adult 18–59', ['COPD'], 'Member with COPD'],
    ['Adult 18–59', ['heart disease'], 'Member with heart disease'],
  ] as const)(
    'prioritizes filtration for %s / %s households',
    (ageGroup, conditions, label) => {
      const current = snapshot()
      const household = profile({
        members: [member({ ageGroup, healthConditions: [...conditions] })],
      })
      const plan = createIndoorCoachPlan({
        snapshot: current,
        forecast: [point(10, 18), point(11, 17)],
        profile: household,
        risk: assessment(current, household),
        planningTime,
      })
      const purifier = plan.recommendations.find(
        ({ id }) => id === 'use-purifier',
      )

      expect(purifier?.appliesTo).toContain(label)
    },
  )

  it('prioritizes free source-reduction actions when no purifier is available', () => {
    const current = snapshot(50)
    const household = profile({
      home: { ...profile().home, purifierAvailable: 'no', budget: 'free only' },
    })
    const plan = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, 50, 120), point(11, 50, 120)],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })

    expect(plan.recommendations.map(({ id }) => id)).toContain(
      'clean-room-no-purifier',
    )
    expect(plan.recommendations.map(({ id }) => id)).not.toContain(
      'consider-purifier',
    )
    expect(plan.recommendations[0]?.costTier).toBe('free')
  })

  it('includes solid-fuel, smoke-source, and active-commute guidance', () => {
    const current = snapshot(50)
    const household = profile({
      home: {
        ...profile().home,
        purifierAvailable: 'no',
        cookingFuel: 'wood',
        kitchenExhaust: 'no',
        smokeExposure: 'sometimes',
      },
      routine: { ...profile().routine, commuteMode: 'cycling' },
    })
    const plan = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, 50, 120), point(11, 50, 120)],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })
    const ids = plan.recommendations.map(({ id }) => id)

    expect(ids).toContain('solid-fuel-cooking')
    expect(ids).toContain('avoid-indoor-smoke')
    expect(ids).toContain('outdoor-entry-routine')
  })

  it('provides ventilation and profile data limitations without inventing indoor readings', () => {
    const current = snapshot()
    const household = profile()
    const plan = createIndoorCoachPlan({
      snapshot: { ...current, isDemoData: true },
      forecast: [],
      profile: household,
      risk: assessment(current, household),
      planningTime,
    })

    expect(plan.dataLimitations.join(' ')).toContain('demo data')
    expect(plan.dataLimitations.join(' ')).toContain(
      'no indoor air-quality sensor',
    )
    expect(plan.safeVentilationWindow.start).toBeNull()
    expect(plan.confidenceScore).toBeLessThan(100)
  })

  it('validates checklist IDs correctly', () => {
    expect(isIndoorChecklistId('close-windows')).toBe(true)
    expect(isIndoorChecklistId('run-purifier')).toBe(true)
    expect(isIndoorChecklistId('clean-damp-or-hepa')).toBe(true)
    expect(isIndoorChecklistId('invalid-checklist-id')).toBe(false)
  })

  it('handles missing pm2.5, missing aqi, and missing weather in data limitations', () => {
    const current = snapshot()
    const incompleteSnapshot: AirQualitySnapshot = {
      ...current,
      pollutants: {
        ...current.pollutants,
        pm2_5: { value: null, unit: 'µg/m³' },
      },
      currentAqi: null,
      weather: undefined,
    }
    const household = profile()
    const plan = createIndoorCoachPlan({
      snapshot: incompleteSnapshot,
      forecast: [],
      profile: household,
      risk: assessment(incompleteSnapshot, household),
      planningTime,
    })

    const limitations = plan.dataLimitations.join(' ')
    expect(limitations).toContain('Current PM2.5 is unavailable')
    expect(limitations).toContain('Current AQI is unavailable')
    expect(limitations).toContain('Weather context is unavailable')
    expect(limitations).toContain('Fewer than 24 forecast hours')
  })

  it('adapts purifier recommendations for vulnerable members and multi-room setups', () => {
    const current = snapshot(80)
    // Vulnerable member
    const vulnerableHousehold = profile({
      members: [member({ ageGroup: 'Child under 5', healthConditions: ['asthma'] })],
      home: {
        ...profile().home,
        purifierAvailable: 'yes',
        purifierLocation: 'multiple rooms',
      },
    })
    const plan = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, 80, 160)],
      profile: vulnerableHousehold,
      risk: assessment(current, vulnerableHousehold),
      planningTime,
    })
    const purifierAction = plan.recommendations.find((r) => r.id === 'use-purifier')?.action
    expect(purifierAction).toContain('members needing the most protection')

    // Non-vulnerable with multiple rooms
    const nonVulnerableHousehold = profile({
      members: [member({ ageGroup: 'Adult 18–59', healthConditions: ['none'] })],
      home: {
        ...profile().home,
        purifierAvailable: 'yes',
        purifierLocation: 'multiple rooms',
      },
    })
    const plan2 = createIndoorCoachPlan({
      snapshot: current,
      forecast: [point(10, 80, 160)],
      profile: nonVulnerableHousehold,
      risk: assessment(current, nonVulnerableHousehold),
      planningTime,
    })
    const purifierAction2 = plan2.recommendations.find((r) => r.id === 'use-purifier')?.action
    expect(purifierAction2).toContain('the room used most by household members')
  })
})
