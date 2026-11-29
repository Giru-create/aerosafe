import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot, ForecastPoint } from '../types/airQuality'
import type {
  FamilyProfile,
  HouseholdMember,
  RiskAssessment,
} from '../types/profile'
import type {
  RoutineDetails,
  SustainablePlanInput,
} from '../types/sustainableAlternatives'
import { assessFamilyRisk } from './riskEngine'
import {
  createSustainablePlan,
  findSafeOutdoorWindow,
} from './sustainableAlternatives'

const member = (overrides: Partial<HouseholdMember> = {}): HouseholdMember => ({
  id: 'm1',
  name: 'Local-only name',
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
    purifierAvailable: 'no',
    purifierLocation: 'none',
    cookingFuel: 'LPG',
    kitchenExhaust: 'yes',
    ventilation: 'limited ventilation',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['none'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
  ...overrides,
})

const point = (
  time: string,
  pm2_5: number | null,
  usAqi: number | null,
): ForecastPoint => ({
  time,
  pm2_5,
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
  overrides: Partial<AirQualitySnapshot> = {},
): AirQualitySnapshot {
  return {
    locationName: 'Delhi',
    latitude: 28.6,
    longitude: 77.2,
    country: 'India',
    timezone: 'UTC',
    retrievedAt: '2026-11-29T10:00:00.000Z',
    pollutants: {
      pm2_5: { value: 12, unit: 'µg/m³' },
      pm10: { value: 20, unit: 'µg/m³' },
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
    ...overrides,
  }
}

const routine = (overrides: Partial<RoutineDetails> = {}): RoutineDetails => ({
  roundTripDistanceKm: 10,
  commuteOutdoorMinutes: 30,
  separateErrandTripsToday: 3,
  availableOptions: [
    'public-transport',
    'carpool',
    'electric-vehicle',
    'walking',
    'cycling',
  ],
  ...overrides,
})

const planningTime = new Date('2026-11-29T10:00:00.000Z')
const clearForecast = [
  point('2026-11-29T10:00', 24, 80),
  point('2026-11-29T11:00', 12, 40),
  point('2026-11-29T12:00', 8, 30),
  point('2026-11-29T13:00', 10, 35),
]

function riskFor(
  current: AirQualitySnapshot,
  household: FamilyProfile,
): RiskAssessment {
  return assessFamilyRisk(current, household, planningTime)
}

function makeInput(
  overrides: Partial<SustainablePlanInput> = {},
): SustainablePlanInput {
  const current = snapshot()
  const household = profile()
  return {
    snapshot: current,
    forecast: clearForecast,
    profile: household,
    risk: riskFor(current, household),
    routine: routine(),
    planningTime,
    ...overrides,
  }
}

describe('sustainable alternatives planner', () => {
  it('selects the lowest-pollution acceptable window within the next 24 hours', () => {
    const window = findSafeOutdoorWindow(
      clearForecast,
      snapshot(),
      profile(),
      riskFor(snapshot(), profile()),
      planningTime,
    )
    expect(window).toMatchObject({
      start: '2026-11-29T12:00',
      end: '2026-11-29T13:00',
      pm2_5: 8,
      isAcceptable: true,
    })
  })

  it('applies a more cautious activity window for a household member with asthma', () => {
    const household = profile({
      members: [member({ healthConditions: ['asthma'] })],
    })
    const current = snapshot()
    const forecast = [
      point('2026-11-29T11:00', 25, 55),
      point('2026-11-29T12:00', 18, 55),
    ]
    expect(
      findSafeOutdoorWindow(
        forecast,
        current,
        household,
        riskFor(current, household),
        planningTime,
      ),
    ).toBeNull()
  })

  it('warns against walking and cycling when conditions are hazardous or data is demo-only', () => {
    const household = profile()
    const current = snapshot({
      isDemoData: true,
      category: 'Hazardous',
      currentAqi: 320,
      pollutants: {
        ...snapshot().pollutants,
        pm2_5: { value: 150, unit: 'µg/m³' },
      },
    })
    const plan = createSustainablePlan(
      makeInput({
        snapshot: current,
        forecast: [
          point('2026-11-29T11:00', 150, 320),
          point('2026-11-29T12:00', 140, 300),
        ],
        profile: household,
        risk: riskFor(current, household),
        routine: routine(),
      }),
    )
    const walking = plan.recommendations.find(
      (item) => item.id === 'transport-walking',
    )
    const exercise = plan.recommendations.find(
      (item) => item.id === 'lower-pollution-activity-window',
    )
    expect(plan.safeOutdoorWindow).toBeNull()
    expect(walking?.exposureImpact).toBe('unsafe')
    expect(walking?.action).toContain('Warning')
    expect(walking?.action).toContain('indoor')
    expect(exercise?.exposureImpact).toBe('unsafe')
    expect(exercise?.action).toContain('postpone')
  })

  it('warns against outdoor travel now even when a lower forecast period may occur later', () => {
    const household = profile()
    const current = snapshot({
      category: 'Hazardous',
      currentAqi: 220,
      pollutants: {
        ...snapshot().pollutants,
        pm2_5: { value: 80, unit: 'µg/m³' },
      },
    })
    const forecast = [
      point('2026-11-29T11:00', 12, 40),
      point('2026-11-29T12:00', 10, 35),
      point('2026-11-29T13:00', 11, 38),
    ]
    const plan = createSustainablePlan(
      makeInput({
        snapshot: current,
        forecast,
        profile: household,
        risk: riskFor(current, household),
        routine: routine({ availableOptions: ['walking'] }),
      }),
    )
    const walking = plan.recommendations.find(
      (item) => item.id === 'transport-walking',
    )
    expect(plan.safeOutdoorWindow).not.toBeNull()
    expect(walking?.exposureImpact).toBe('unsafe')
    expect(walking?.action).toContain('current outdoor conditions are poor')
    expect(walking?.action).toContain('motorized alternative')
  })

  it('builds selected public transport, carpool, EV, walking, and cycling recommendations', () => {
    const plan = createSustainablePlan(makeInput())
    const ids = plan.recommendations.map((item) => item.id)
    expect(ids).toEqual(
      expect.arrayContaining([
        'transport-public-transport',
        'transport-carpool',
        'transport-electric-vehicle',
        'transport-walking',
        'transport-cycling',
      ]),
    )
    expect(
      plan.recommendations.find(
        (item) => item.id === 'transport-public-transport',
      ),
    ).toMatchObject({ emissionImpact: 'lower', estimatedCO2SavedKg: 1.32 })
  })

  it('compares the routine using only supplied commute time, distance, and errand count', () => {
    const plan = createSustainablePlan(makeInput())
    expect(plan.routineComparison).toMatchObject({
      currentCommuteMode: 'car',
      currentOutdoorMinutes: 30,
      estimatedCO2SavedKg: 1.4,
      tripsCombinedOrAvoided: 2,
    })
    expect(plan.estimatedImpact.estimatedCO2SavedKg).toBe(1.4)
  })

  it('handles missing profile and distance without inventing personal details or emission savings', () => {
    const plan = createSustainablePlan(
      makeInput({
        profile: null,
        risk: null,
        routine: routine({
          roundTripDistanceKm: null,
          commuteOutdoorMinutes: null,
          separateErrandTripsToday: null,
          availableOptions: [],
        }),
      }),
    )
    expect(plan.recommendations.length).toBeGreaterThan(0)
    expect(plan.routineComparison.currentCommuteMode).toBe('Not provided')
    expect(plan.routineComparison.estimatedCO2SavedKg).toBeNull()
    expect(plan.confidenceScore).toBeLessThan(80)
  })

  it('handles missing air-quality data conservatively and exposes data limitations', () => {
    const plan = createSustainablePlan(
      makeInput({
        snapshot: null,
        forecast: [],
        profile: null,
        risk: null,
        routine: routine({
          roundTripDistanceKm: null,
          commuteOutdoorMinutes: null,
          separateErrandTripsToday: null,
          availableOptions: ['walking'],
        }),
      }),
    )
    expect(plan.safeOutdoorWindow).toBeNull()
    expect(
      plan.recommendations.find((item) => item.id === 'transport-walking')
        ?.exposureImpact,
    ).toBe('unsafe')
    expect(plan.dataLimitations.join(' ')).toContain('No commute distance')
    expect(plan.confidenceScore).toBeLessThan(60)
  })

  it('tailors household alternatives for solid-fuel cooking and higher-risk profile context', () => {
    const household = profile({
      members: [member({ ageGroup: 'Child under 5' })],
      home: { ...profile().home, cookingFuel: 'biomass' },
    })
    const current = snapshot()
    const plan = createSustainablePlan(
      makeInput({ profile: household, risk: riskFor(current, household) }),
    )
    expect(plan.recommendations.map((item) => item.id)).toContain(
      'cleaner-cooking',
    )
    expect(plan.safeOutdoorWindow?.pm2_5).toBe(8)
  })

  it('supports remote work and records feasibility when no transport is selected', () => {
    const remotePlan = createSustainablePlan(
      makeInput({ routine: routine({ availableOptions: ['remote'] }) }),
    )
    expect(remotePlan.recommendations.find((item) => item.id === 'transport-remote')).toMatchObject({
      feasibility: 'moderate',
      costTier: 'free',
    })
    expect(remotePlan.routineComparison.recommendedCommuteMode).toBe('Remote work or class')

    const noOptions = createSustainablePlan(
      makeInput({ routine: routine({ availableOptions: [], roundTripDistanceKm: null }) }),
    )
    expect(noOptions.overallFeasibility).toBe('moderate')
    expect(noOptions.routineComparison.recommendedCommuteMode).toBe('car')
  })

  it('uses AQI-only forecasts, rejects invalid windows, and respects timezone boundaries', () => {
    const current = snapshot({ timezone: 'Asia/Kolkata' })
    const selected = findSafeOutdoorWindow(
      [point('2026-11-29T05:30:00Z', null, 40)],
      current,
      profile(),
      null,
      new Date('2026-11-29T04:30:00Z'),
    )
    expect(selected).toMatchObject({ start: '2026-11-29T11:00', pm2_5: null, aqi: 40 })

    expect(findSafeOutdoorWindow(
      [point('invalid', 10, 20)],
      current,
      profile(),
      null,
      planningTime,
    )).toBeNull()
    expect(findSafeOutdoorWindow(clearForecast, snapshot({ isDemoData: true }), profile(), null, planningTime)).toBeNull()
  })

  it('handles options sorting with equal impact rank and varying emissions estimates', () => {
    // Both options have 'similar' exposure impact (e.g. public-transport, carpool, remote when commute is car)
    // 1) Both have estimates: carpool saves 0.96kg, public-transport saves 1.32kg -> public-transport comes first
    const plan = createSustainablePlan(
      makeInput({
        routine: routine({
          availableOptions: ['carpool', 'public-transport'],
          roundTripDistanceKm: 10,
        }),
      }),
    )
    expect(plan.routineComparison.recommendedCommuteMode).toBe('Public transport')

    // 2) roundTripDistanceKm: null -> neither has estimate (lines 407)
    const planNoDist = createSustainablePlan(
      makeInput({
        routine: routine({
          availableOptions: ['carpool', 'public-transport'],
          roundTripDistanceKm: null,
        }),
      }),
    )
    expect(planNoDist.recommendations.length).toBeGreaterThan(0)
  })

  it('adjusts confidence score for missing pollutants and null profile', () => {
    // Missing pm2_5 and currentAqi (line 703)
    const emptyPollutants = snapshot({
      pollutants: {
        pm2_5: { value: null, unit: 'µg/m³' },
        pm10: { value: null, unit: 'µg/m³' },
        nitrogenDioxide: { value: null, unit: 'µg/m³' },
        ozone: { value: null, unit: 'µg/m³' },
        carbonMonoxide: { value: null, unit: 'µg/m³' },
        sulphurDioxide: { value: null, unit: 'µg/m³' },
      },
      currentAqi: null,
    })
    const lowConfPlan = createSustainablePlan(
      makeInput({
        snapshot: emptyPollutants,
        profile: null,
        forecast: [point('2026-11-29T11:00:00Z', null, null)], // usableForecast < 3
        routine: routine({ roundTripDistanceKm: null }),
        planningTime: undefined, // covers planningTime ?? new Date()
      }),
    )
    expect(lowConfPlan.confidenceScore).toBeLessThan(40)
  })
})
