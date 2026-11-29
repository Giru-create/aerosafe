import {
  DailyPlanSchema,
  type DailyPlan,
} from '../server/ai/schemas/dailyPlanSchema'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile } from '../types/profile'
import { toAiFamilyProfile } from './profilePayload'

export type PlanRequestContext = {
  language: 'English' | 'Hindi'
  location: {
    name: string
    country: string
    latitude: number
    longitude: number
    timezone: string
  }
  currentDateTime: string
  airQuality: AirQualitySnapshot
  forecast: AirQualitySnapshot['forecast']
  familyProfile: FamilyProfile
}

export async function fetchDailyPlan(
  context: PlanRequestContext,
): Promise<DailyPlan & { errorMessage?: string }> {
  const response = await fetch('/api/daily-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...context,
      language: context.language,
      familyProfile: toAiFamilyProfile(context.familyProfile),
    }),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(body?.error ?? 'The daily plan could not be generated.')
  }
  const parsed = DailyPlanSchema.safeParse(await response.json())
  if (!parsed.success)
    throw new Error('The plan service returned an invalid plan.')
  return parsed.data
}
