import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import type { DailyPlan } from '../server/ai/schemas/dailyPlanSchema'
import { recomputePlanImpacts } from '../services/impact/planImpact'

export function createFallbackPlan(
  snapshot: AirQualitySnapshot | null,
  profile: FamilyProfile | null,
  risk: RiskAssessment,
  now = new Date(),
): DailyPlan {
  const pm25 = snapshot?.pollutants.pm2_5.value ?? null
  const hazardousAir =
    snapshot !== null &&
    (snapshot.category === 'Very Unhealthy' ||
      snapshot.category === 'Hazardous' ||
      (snapshot.currentAqi !== null && snapshot.currentAqi >= 151) ||
      (pm25 !== null && pm25 >= 75))
  const riskElevated =
    risk.level === 'high' || risk.level === 'very high' || hazardousAir
  const commute = profile?.routine.commuteMode ?? 'other'
  const best = snapshot?.forecast
    .slice(0, 24)
    .filter((point) => point.pm2_5 !== null)
    .sort((a, b) => (a.pm2_5 ?? 999) - (b.pm2_5 ?? 999))[0]

  const bestTime = best?.time
    ? new Intl.DateTimeFormat(undefined, {
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(best.time))
    : 'a forecast window with lower PM2.5'

  const schedule = [
    {
      time: 'Next 2 hours',
      activity: 'Plan immediate movement',
      recommendedAction: riskElevated
        ? 'Limit unnecessary outdoor time and check local official advisories before travel.'
        : 'Keep planned outdoor errands short and monitor local conditions.',
      reason:
        pm25 !== null
          ? `Current supplied PM2.5 is ${pm25.toFixed(1)} µg/m³.`
          : 'Live PM2.5 is unavailable.',
      estimatedImpact: 'May reduce unnecessary short-term outdoor exposure.',
      confidence: 'medium' as const,
      category: 'errands' as const,
    },
    {
      time: 'Next commute',
      activity: `${commute} commute`,
      recommendedAction:
        commute === 'walking' || commute === 'cycling'
          ? `Use a lower-exposure route and consider moving the trip toward ${bestTime} if practical.`
          : 'Use the usual commute, but avoid prolonged idling and check local advisories.',
      reason:
        'The plan uses your supplied routine and the next 24-hour forecast.',
      estimatedImpact:
        'May reduce travel exposure or emissions depending on route and timing.',
      confidence: 'medium' as const,
      category: 'commute' as const,
    },
    {
      time: 'Before outdoor exercise',
      activity:
        profile?.routine.exercise === 'none'
          ? 'Routine activity'
          : (profile?.routine.exercise ?? 'Outdoor activity'),
      recommendedAction: hazardousAir
        ? 'Avoid strenuous outdoor exercise while current supplied air-quality conditions are very unhealthy or hazardous. Consider an indoor alternative or postponing, and follow local official advisories.'
        : riskElevated
          ? 'Choose indoors or postpone vigorous outdoor exercise until conditions improve.'
          : `If outside, use ${bestTime} and keep activity moderate.`,
      reason:
        'This adapts the recommendation to the supplied risk level and forecast.',
      estimatedImpact:
        'May reduce exposure during higher-breathing-demand activity.',
      confidence: 'medium' as const,
      category: 'exercise' as const,
    },
  ]

  const indoorAction = {
    action:
      profile?.home.purifierAvailable === 'yes'
        ? 'Run the air purifier in the room where household members spend the most time.'
        : 'Create a cleaner indoor room using sealed windows and existing clean-air resources.',
    whenToDoIt: 'Before the highest-risk forecast period',
    whyItHelps:
      'Reducing indoor particle entry can lower indoor particle exposure, depending on room size and equipment.',
    effectiveness: 'medium' as const,
    costTier:
      profile?.home.purifierAvailable === 'yes'
        ? ('free' as const)
        : ('low' as const),
    evidenceNote:
      'Effectiveness varies with filter condition, room size, and ventilation.',
  }

  const plan: DailyPlan = {
    riskLevel: risk.level,
    headline: riskElevated
      ? 'Keep exposure lower and shift essential outdoor activities when practical.'
      : 'Maintain simple lower-exposure habits through the next 24 hours.',
    planGeneratedAt: now.toISOString(),
    dataSource: [
      snapshot?.isDemoData ? 'forecast' : 'live',
      'forecast',
      'user-profile',
      'general-guidance',
    ],
    dailySchedule: schedule,
    indoorActions: [indoorAction],
    sustainableAlternatives: [
      {
        alternative:
          commute === 'walking' || commute === 'cycling'
            ? 'Use public transport or carpool for longer trips.'
            : 'Choose public transport, carpooling, or the lowest feasible private travel option.',
        feasibility: 'moderate',
        estimatedBenefit:
          'May reduce estimated travel emissions depending on distance and occupancy.',
        tradeoffs: 'Travel time and route availability vary.',
        bestTimeWindow: bestTime,
      },
    ],
    healthWarnings: [
      'This plan is general guidance, not medical advice or a diagnosis.',
      'Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
    ],
    dataLimitations: [
      snapshot?.isDemoData
        ? 'The supplied air-quality snapshot is demo data, not live observations.'
        : 'Forecast conditions can change; readings may not represent every nearby location.',
      'Missing measurements and household details limit personalization.',
    ],
    confidenceScore: snapshot ? 72 : 45,
    isFallback: true,
  }
  return recomputePlanImpacts(plan, snapshot, profile)
}
