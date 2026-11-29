import type { AirQualitySnapshot } from '../../types/airQuality'
import type { FamilyProfile } from '../../types/profile'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import {
  estimateCO2Savings,
  estimateExposureReduction,
  type HourlyPM2_5,
} from './impactModel'
import type { ImpactTravelMode } from './emissionFactors'

/**
 * Replaces any model-supplied impact estimates with calculations from trusted
 * context. Missing routine duration or trip-distance details remain unestimated.
 */
export function recomputePlanImpacts(
  plan: DailyPlan,
  snapshot: AirQualitySnapshot | null,
  profile: FamilyProfile | null,
): DailyPlan {
  const readings = hourlyReadings(snapshot)
  const fromMode = commuteMode(profile?.routine.commuteMode)

  return {
    ...plan,
    dailySchedule: plan.dailySchedule.map((item) => ({
      ...item,
      estimatedImpact:
        item.category === 'commute'
          ? 'No numeric exposure or emissions estimate: add activity durations, forecast times, and trip details in the Impact Explainer.'
          : isOutdoorCategory(item.category)
            ? 'No numeric exposure estimate: add comparable activity durations and forecast times in the Impact Explainer.'
            : 'No numeric estimate is available for this item; review its explanation and limitations.',
      impact: {
        ...(isOutdoorCategory(item.category)
          ? {
              exposureReduction: estimateExposureReduction({
                baselineSchedule: [],
                plannedSchedule: [],
                hourlyPM2_5: readings,
              }),
            }
          : {}),
        ...(item.category === 'commute'
          ? {
              co2Savings: estimateCO2Savings({
                distanceKm: null,
                fromMode,
                toMode: 'unknown',
              }),
            }
          : {}),
      },
    })),
  }
}

function isOutdoorCategory(
  category: DailyPlan['dailySchedule'][number]['category'],
): boolean {
  return ['commute', 'school', 'exercise', 'errands'].includes(category)
}

function hourlyReadings(snapshot: AirQualitySnapshot | null): HourlyPM2_5[] {
  if (!snapshot) return []
  const forecast = snapshot.forecast.flatMap((point) =>
    point.pm2_5 === null
      ? []
      : [{ time: point.time, value: point.pm2_5, source: 'forecast' as const }],
  )
  const current =
    snapshot.pollutants.pm2_5.value === null
      ? []
      : [
          {
            time: snapshot.retrievedAt,
            value: snapshot.pollutants.pm2_5.value,
            source: 'live' as const,
          },
        ]
  return [...current, ...forecast]
}

function commuteMode(
  mode: FamilyProfile['routine']['commuteMode'] | undefined,
): ImpactTravelMode {
  switch (mode) {
    case 'car':
    case 'bus':
    case 'walking':
    case 'cycling':
      return mode
    case 'two-wheeler':
      return 'motorcycle'
    case 'metro/train':
      return 'rail'
    case 'work from home':
      return 'remote'
    default:
      return 'unknown'
  }
}
