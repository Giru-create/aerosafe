import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { recomputePlanImpacts } from './planImpact'

const snapshot: AirQualitySnapshot = {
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

const plan: DailyPlan = {
  riskLevel: 'moderate',
  headline: 'Keep outdoor time flexible.',
  planGeneratedAt: '2026-11-29T10:00:00.000Z',
  dataSource: ['live', 'forecast', 'user-profile'],
  dailySchedule: [
    {
      time: '6 PM',
      activity: 'Commute',
      recommendedAction: 'Consider public transport.',
      reason: 'Planning suggestion.',
      estimatedImpact: 'Gemini supplied 99% lower exposure.',
      confidence: 'medium',
      category: 'commute',
      impact: {
        exposureReduction: {
          value: 99,
          confidence: 'live',
          limitation: 'Model-supplied value.',
        },
        co2Savings: {
          value: 99,
          confidence: 'general',
          limitation: 'Model-supplied value.',
        },
      },
    },
  ],
  indoorActions: [],
  sustainableAlternatives: [],
  healthWarnings: [],
  dataLimitations: [],
  confidenceScore: 70,
  isFallback: false,
}

describe('recomputePlanImpacts', () => {
  it('replaces model-supplied numbers with deterministic unavailable estimates when inputs are missing', () => {
    const result = recomputePlanImpacts(plan, snapshot, null)
    const item = result.dailySchedule[0]!

    expect(item.estimatedImpact).not.toContain('99%')
    expect(item.estimatedImpact).toContain('No numeric')
    expect(item.impact?.exposureReduction?.value).toBeNull()
    expect(item.impact?.co2Savings?.value).toBeNull()
    expect(item.impact?.co2Savings?.limitation).toContain('distance')
  })
})
