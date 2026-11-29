import { describe, expect, it } from 'vitest'
import { DailyPlanSchema, GeminiDailyPlanSchema } from './dailyPlanSchema'

const validPlan = {
  riskLevel: 'moderate',
  headline: 'Keep outdoor time flexible.',
  planGeneratedAt: '2026-11-29T10:00:00.000Z',
  dataSource: ['live', 'forecast', 'user-profile'],
  dailySchedule: [
    {
      time: '6 PM',
      activity: 'Exercise',
      recommendedAction: 'Move walking to a lower forecast window.',
      reason: 'The forecast indicates lower PM2.5 earlier.',
      estimatedImpact: 'May reduce exposure during the activity.',
      confidence: 'medium',
      category: 'exercise',
    },
  ],
  indoorActions: [],
  sustainableAlternatives: [],
  healthWarnings: ['Follow local official advisories.'],
  dataLimitations: ['Forecast conditions can change.'],
  confidenceScore: 70,
  isFallback: false,
}

describe('DailyPlanSchema', () => {
  it('accepts valid structured Gemini output', () => {
    expect(DailyPlanSchema.safeParse(validPlan).success).toBe(true)
  })
  it('rejects invalid enum and out-of-range output', () => {
    expect(
      DailyPlanSchema.safeParse({ ...validPlan, riskLevel: 'critical' })
        .success,
    ).toBe(false)
    expect(
      DailyPlanSchema.safeParse({ ...validPlan, confidenceScore: 101 }).success,
    ).toBe(false)
  })

  it('strips optional model-supplied impact values before deterministic recomputation', () => {
    const plan = {
      ...validPlan,
      dailySchedule: [
        {
          ...validPlan.dailySchedule[0],
          impact: {
            exposureReduction: {
              value: 99,
              confidence: 'live',
              limitation: 'Model claim.',
            },
            co2Savings: {
              value: 99,
              confidence: 'general',
              limitation: 'Model claim.',
            },
          },
        },
      ],
    }

    const parsed = GeminiDailyPlanSchema.parse(plan)
    expect(parsed.dailySchedule[0]).not.toHaveProperty('impact')
    expect(
      DailyPlanSchema.safeParse({
        ...parsed,
        dailySchedule: [
          {
            ...parsed.dailySchedule[0],
            impact: {
              exposureReduction: {
                value: null,
                confidence: 'general',
                limitation: 'Recomputed.',
              },
            },
          },
        ],
      }).success,
    ).toBe(true)
  })
})
