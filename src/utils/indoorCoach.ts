import { getAQICategory } from './aqi'
import { RISK_THRESHOLDS } from '../config/riskConfig'
import type { AirQualitySnapshot, ForecastPoint } from '../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import {
  INDOOR_CHECKLIST_IDS,
  type IndoorChecklistItem,
  type IndoorCoachPlan,
  type IndoorRecommendation,
  type IndoorRiskLevel,
  type SafeVentilationWindow,
} from '../types/indoorCoach'

const DAY_MS = 24 * 60 * 60 * 1000
const POOR_AQI_CATEGORIES = new Set([
  'Unhealthy for Sensitive Groups',
  'Unhealthy',
  'Very Unhealthy',
  'Hazardous',
])

export const DEFAULT_INDOOR_CHECKLIST: IndoorChecklistItem[] = [
  { id: 'check-air-quality', label: 'Check today’s AQI and forecast.' },
  {
    id: 'run-purifier',
    label:
      'Run an air purifier in the main sleeping or living area, if available.',
  },
  { id: 'use-kitchen-exhaust', label: 'Use kitchen exhaust while cooking.' },
  {
    id: 'avoid-indoor-smoke',
    label: 'Avoid indoor smoking, vaping, incense, and candles.',
  },
  {
    id: 'close-windows',
    label: 'Keep windows closed during high-pollution periods.',
  },
  {
    id: 'ventilate-window',
    label:
      'Ventilate briefly during the recommended lower-pollution window, if one exists.',
  },
  {
    id: 'clean-damp-or-hepa',
    label: 'Clean with damp dusting or a HEPA-filter vacuum.',
  },
  {
    id: 'check-filter',
    label:
      'Check purifier filter status according to the manufacturer’s instructions.',
  },
  {
    id: 'close-bedroom-door',
    label:
      'Keep the bedroom door closed during sleep if helpful for filtration.',
  },
  {
    id: 'remove-outdoor-shoes',
    label: 'Remove outdoor shoes at the entrance.',
  },
]

type CoachInput = {
  snapshot: AirQualitySnapshot
  forecast: ForecastPoint[]
  profile: FamilyProfile
  risk: RiskAssessment
  planningTime?: Date
}

type ForecastSample = {
  index: number
  point: ForecastPoint
  aqi: number | null
  aqiCategory: ReturnType<typeof getAQICategory> | null
  severity: number
  poor: boolean
}

const riskOrder: Record<IndoorRiskLevel, number> = {
  low: 0,
  moderate: 1,
  high: 2,
  'very high': 3,
}

function categorySeverity(category: string | null): number {
  if (!category || category === 'Good') return 0
  if (category === 'Moderate') return 1
  if (category === 'Unhealthy for Sensitive Groups') return 2
  if (category === 'Unhealthy') return 3
  return 4
}

function riskFromProfileAndData(
  snapshot: AirQualitySnapshot,
  profile: FamilyProfile,
  assessment: RiskAssessment,
): IndoorRiskLevel {
  let environmentalSeverity = categorySeverity(snapshot.category)
  const pm25 = snapshot.pollutants.pm2_5.value
  if (pm25 !== null) {
    if (pm25 >= RISK_THRESHOLDS.pm25VeryHigh)
      environmentalSeverity = Math.max(environmentalSeverity, 4)
    else if (pm25 >= RISK_THRESHOLDS.pm25High)
      environmentalSeverity = Math.max(environmentalSeverity, 3)
    else if (pm25 >= RISK_THRESHOLDS.pm25Moderate)
      environmentalSeverity = Math.max(environmentalSeverity, 2)
    else if (pm25 >= 12)
      environmentalSeverity = Math.max(environmentalSeverity, 1)
  }

  const sourceSeverity =
    profile.home.smokeExposure === 'yes'
      ? 2
      : profile.home.smokeExposure === 'sometimes' ||
          ['biomass', 'wood', 'coal'].includes(profile.home.cookingFuel)
        ? 1
        : 0
  const assessmentSeverity = riskOrder[assessment.level]
  const severity = Math.max(
    environmentalSeverity,
    sourceSeverity,
    assessmentSeverity,
  )

  if (severity >= 4) return 'very high'
  if (severity === 3) return 'high'
  if (severity > 0) return 'moderate'
  return 'low'
}

function localDateTimeKey(date: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  )
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`
}

function forecastTimeKey(time: string, timezone: string): string | null {
  const parsed = new Date(time)
  if (!Number.isFinite(parsed.getTime())) return null
  if (/Z$|[+-]\d\d:\d\d$/.test(time)) return localDateTimeKey(parsed, timezone)
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(time) ? time.slice(0, 16) : null
}

function sampleForecast(
  point: ForecastPoint,
  index: number,
  pm25Threshold: number,
): ForecastSample | null {
  const pm25 = Number.isFinite(point.pm2_5) ? point.pm2_5 : null
  const aqi = Number.isFinite(point.usAqi)
    ? point.usAqi
    : Number.isFinite(point.europeanAqi)
      ? point.europeanAqi
      : null
  if (pm25 === null && aqi === null) return null
  const aqiIndex = point.usAqi !== null ? 'us' : 'european'
  const aqiCategory = aqi === null ? null : getAQICategory(aqi, aqiIndex)
  const aqiSeverity = categorySeverity(aqiCategory)
  const pmSeverity =
    pm25 === null
      ? 0
      : pm25 >= RISK_THRESHOLDS.pm25VeryHigh
        ? 4
        : pm25 >= RISK_THRESHOLDS.pm25High
          ? 3
          : pm25 >= pm25Threshold
            ? 2
            : 0
  const severity = Math.max(aqiSeverity, pmSeverity)
  const poor =
    severity >= 2 ||
    (aqiCategory !== null && POOR_AQI_CATEGORIES.has(aqiCategory))

  return {
    index,
    point,
    aqi,
    aqiCategory,
    severity,
    poor,
  }
}

function addOneHour(time: string): string | null {
  if (/Z$|[+-]\d\d:\d\d$/.test(time)) {
    const date = new Date(time)
    if (!Number.isFinite(date.getTime())) return null
    return new Date(date.getTime() + 60 * 60 * 1000).toISOString()
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(time)
  if (!match) return null
  const date = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]) + 1,
      Number(match[5]),
    ),
  )
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}T${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

function findVentilationWindow(
  forecast: ForecastPoint[],
  snapshot: AirQualitySnapshot,
  planningTime: Date,
): SafeVentilationWindow {
  const startKey = localDateTimeKey(planningTime, snapshot.timezone)
  const endKey = localDateTimeKey(
    new Date(planningTime.getTime() + DAY_MS),
    snapshot.timezone,
  )
  const samples = forecast
    .map((point, index) => ({
      point,
      index,
      key: forecastTimeKey(point.time, snapshot.timezone),
    }))
    .filter(
      (entry): entry is { point: ForecastPoint; index: number; key: string } =>
        entry.key !== null && entry.key >= startKey && entry.key < endKey,
    )
    .map(({ point, index }) =>
      sampleForecast(point, index, RISK_THRESHOLDS.pm25Moderate),
    )
    .filter((sample): sample is ForecastSample => sample !== null)

  const candidates: ForecastSample[][] = []
  for (let index = 0; index < samples.length; index += 1) {
    const first = samples[index]
    if (!first || first.poor) continue
    const second = samples[index + 1]
    if (second && second.index === first.index + 1 && !second.poor)
      candidates.push([first, second])
    else candidates.push([first])
  }

  candidates.sort((left, right) => {
    const leftSeverity = Math.max(...left.map((sample) => sample.severity))
    const rightSeverity = Math.max(...right.map((sample) => sample.severity))
    if (leftSeverity !== rightSeverity) return leftSeverity - rightSeverity
    const leftPm = left.flatMap(({ point }) =>
      point.pm2_5 === null ? [] : [point.pm2_5],
    )
    const rightPm = right.flatMap(({ point }) =>
      point.pm2_5 === null ? [] : [point.pm2_5],
    )
    if (leftPm.length > 0 && rightPm.length === 0) return -1
    if (rightPm.length > 0 && leftPm.length === 0) return 1
    if (leftPm.length > 0 && rightPm.length > 0) {
      const leftAverage =
        leftPm.reduce((sum, value) => sum + value, 0) / leftPm.length
      const rightAverage =
        rightPm.reduce((sum, value) => sum + value, 0) / rightPm.length
      if (leftAverage !== rightAverage) return leftAverage - rightAverage
    }
    const leftAqi = left.flatMap(({ aqi }) => (aqi === null ? [] : [aqi]))
    const rightAqi = right.flatMap(({ aqi }) => (aqi === null ? [] : [aqi]))
    const leftAverage =
      leftAqi.length > 0
        ? leftAqi.reduce((sum, value) => sum + value, 0) / leftAqi.length
        : Number.POSITIVE_INFINITY
    const rightAverage =
      rightAqi.length > 0
        ? rightAqi.reduce((sum, value) => sum + value, 0) / rightAqi.length
        : Number.POSITIVE_INFINITY
    return leftAverage - rightAverage
  })

  const selected = candidates[0]
  if (!selected) {
    const hasForecast = forecast.some(
      (point) => forecastTimeKey(point.time, snapshot.timezone) !== null,
    )
    const reason = hasForecast
      ? 'Available outdoor forecast periods are poor or lack enough pollutant data to identify a lower-pollution window.'
      : 'There is not enough forecast data to identify a lower-pollution window.'
    return {
      start: null,
      end: null,
      pm2_5: null,
      aqi: null,
      category: null,
      recommendation:
        'Keep windows closed; outdoor air is expected to remain poor or cannot be assessed.',
      reason: `${reason} Prioritize filtration if available and reduce indoor pollution sources.`,
      confidence: hasForecast ? 'medium' : 'low',
    }
  }

  const pmValues = selected
    .map(({ point }) => point.pm2_5)
    .filter(
      (value): value is number => value !== null && Number.isFinite(value),
    )
  const aqiValues = selected
    .map(({ aqi }) => aqi)
    .filter(
      (value): value is number => value !== null && Number.isFinite(value),
    )
  const category =
    selected
      .map(({ aqiCategory }) => aqiCategory)
      .filter((value): value is NonNullable<typeof value> => value !== null)
      .sort(
        (left, right) => categorySeverity(right) - categorySeverity(left),
      )[0] ?? null
  const firstTime = selected[0]?.point.time ?? null
  const lastTime = selected[selected.length - 1]?.point.time ?? null
  const end = lastTime ? addOneHour(lastTime) : null
  const confidence =
    snapshot.isDemoData ||
    selected.length === 1 ||
    (pmValues.length === 0 && aqiValues.length === 0)
      ? 'low'
      : 'medium'

  return {
    start: firstTime,
    end,
    pm2_5:
      pmValues.length > 0
        ? Math.round(
            (pmValues.reduce((sum, value) => sum + value, 0) /
              pmValues.length) *
              10,
          ) / 10
        : null,
    aqi:
      aqiValues.length > 0
        ? Math.round(
            aqiValues.reduce((sum, value) => sum + value, 0) / aqiValues.length,
          )
        : null,
    category,
    recommendation:
      'Good time to ventilate briefly, if weather and indoor conditions permit.',
    reason:
      'This is the lowest-pollution one-to-two-hour period found in the supplied next-24-hour forecast. Forecasts are estimates and do not measure indoor air.',
    confidence,
  }
}

function householdLabels(profile: FamilyProfile): string[] {
  const labels = new Set<string>()
  for (const member of profile.members) {
    if (
      member.ageGroup === 'Child under 5' ||
      member.ageGroup === 'Older adult 60+'
    ) {
      labels.add(member.ageGroup)
    }
    if (member.healthConditions.includes('asthma'))
      labels.add('Member with asthma')
    if (member.healthConditions.includes('COPD')) labels.add('Member with COPD')
    if (member.healthConditions.includes('heart disease'))
      labels.add('Member with heart disease')
    if (member.healthConditions.includes('pregnancy'))
      labels.add('Pregnant household member')
    if (member.healthConditions.includes('other lung condition'))
      labels.add('Member with a lung condition')
  }
  return labels.size > 0 ? [...labels] : ['whole household']
}

function addRecommendation(
  recommendations: IndoorRecommendation[],
  profile: FamilyProfile,
  item: Omit<IndoorRecommendation, 'appliesTo' | 'confidence'> & {
    confidence?: IndoorRecommendation['confidence']
  },
): void {
  recommendations.push({
    ...item,
    appliesTo: householdLabels(profile),
    confidence: item.confidence ?? 'medium',
  })
}

function getRecommendations(
  snapshot: AirQualitySnapshot,
  profile: FamilyProfile,
  window: SafeVentilationWindow,
): IndoorRecommendation[] {
  const recommendations: IndoorRecommendation[] = []
  const pm25 = snapshot.pollutants.pm2_5.value
  const outdoorPoor =
    categorySeverity(snapshot.category) >= 2 ||
    (pm25 !== null && pm25 >= RISK_THRESHOLDS.pm25Moderate)
  const vulnerable = householdLabels(profile)[0] !== 'whole household'

  if (window.start && window.end) {
    addRecommendation(recommendations, profile, {
      id: 'brief-ventilation',
      category: 'Ventilation',
      title: 'Ventilate during the lower-pollution window',
      action: `Open windows briefly between ${window.start} and ${window.end} only if outdoor conditions are comfortable; close them again afterward.`,
      whenToDoIt: 'During the recommended window shown above.',
      whyItHelps:
        'The supplied forecast identifies this as the lowest-pollution period in the next 24 hours. Short, timed ventilation may refresh indoor air when outdoor conditions are more favorable.',
      effectiveness: 'medium',
      costTier: 'free',
      evidenceNote:
        'This is based on outdoor forecasts, not an indoor sensor. Do not ventilate if local conditions or official advisories indicate otherwise.',
    })
  } else {
    addRecommendation(recommendations, profile, {
      id: 'keep-windows-closed',
      category: 'Ventilation',
      title: 'Limit outdoor air entering during poor periods',
      action:
        'Keep windows closed while the supplied forecast remains poor. Use exhaust ventilation or filtration already available, and reassess with updated local data.',
      whenToDoIt:
        'During high-pollution periods and whenever local advisories recommend limiting outdoor exposure.',
      whyItHelps:
        'Reducing uncontrolled outdoor air entry can help limit particles entering the home; it does not measure or guarantee indoor air quality.',
      effectiveness: 'medium',
      costTier: 'free',
      evidenceNote:
        'Avoid sealing combustion appliances or blocking required ventilation. Follow appliance and local safety guidance.',
    })
  }

  if (profile.home.purifierAvailable === 'yes') {
    const room = vulnerable
      ? 'the room where the household members needing the most protection spend the most time'
      : profile.home.purifierLocation === 'multiple rooms'
        ? 'the room used most by household members'
        : profile.home.purifierLocation
    addRecommendation(recommendations, profile, {
      id: 'use-purifier',
      category: 'Air purification',
      title: 'Place filtration where it is most useful',
      action: `Run the available purifier in ${room}, following its operating and room-size instructions.`,
      whenToDoIt:
        'When outdoor pollution is elevated and household members are spending time in that room.',
      whyItHelps:
        'A correctly sized, maintained purifier may reduce airborne particles in the room where it runs. Results depend on room size, filter condition, placement, and use.',
      effectiveness: 'medium',
      costTier: 'free',
      evidenceNote:
        'Do not treat filtration as a substitute for official advisories or medical care. Follow the manufacturer’s instructions.',
      confidence: 'medium',
    })
    addRecommendation(recommendations, profile, {
      id: 'purifier-during-sleep',
      category: 'Sleep',
      title: 'Use available filtration during sleep',
      action:
        'If practical, run the purifier in the bedroom during sleep and keep the bedroom door closed if that improves circulation through the room.',
      whenToDoIt:
        'Before bedtime and overnight, following the purifier instructions.',
      whyItHelps:
        'Running filtration in the room where people spend many hours may reduce airborne particles there, depending on the device and room conditions.',
      effectiveness: 'medium',
      costTier: 'free',
      evidenceNote:
        'Effectiveness varies by room size, filter condition, airflow, and noise or comfort needs.',
    })
  } else if (profile.home.budget === 'free only') {
    addRecommendation(recommendations, profile, {
      id: 'clean-room-no-purifier',
      category: 'Air purification',
      title: 'Choose a lower-particle room without buying equipment',
      action:
        'Keep one frequently used room tidy, reduce indoor particle sources, and keep its windows closed when outdoor air is poor.',
      whenToDoIt: 'During poor outdoor-air periods.',
      whyItHelps:
        'Reducing particle sources and limiting entry can support a cleaner indoor space without assuming a purifier is available.',
      effectiveness: 'low',
      costTier: 'free',
      evidenceNote:
        'This does not replace filtration or guarantee a particular indoor air level.',
    })
  } else {
    addRecommendation(recommendations, profile, {
      id: 'consider-purifier',
      category: 'Air purification',
      title: 'Consider filtration if it fits your budget',
      action:
        'If feasible, compare a properly sized particle-filtering purifier and replacement-filter costs for the room used most by household members; no specific brand is required.',
      whenToDoIt:
        'When planning household resources, not as an urgent purchase.',
      whyItHelps:
        'Appropriately sized filtration may reduce airborne particles in a room when operated and maintained as directed.',
      effectiveness: 'medium',
      costTier: 'medium',
      evidenceNote:
        'Check room-size guidance, filter availability, maintenance cost, and noise; performance varies by device and use.',
    })
  }

  if (profile.home.kitchenExhaust === 'yes') {
    addRecommendation(recommendations, profile, {
      id: 'kitchen-exhaust',
      category: 'Cooking',
      title: 'Use kitchen exhaust while cooking',
      action:
        'Switch on the kitchen exhaust before cooking and leave it running briefly afterward, following its instructions.',
      whenToDoIt: 'Whenever cooking, especially when using high-heat methods.',
      whyItHelps:
        'Exhaust that vents outdoors can remove some cooking-related particles and gases from the kitchen.',
      effectiveness: 'medium',
      costTier: 'free',
      evidenceNote:
        'Effect depends on the hood, airflow, maintenance, and whether it vents outdoors. When outdoor air is poor, avoid opening a window unless the selected window and conditions allow it.',
    })
  } else {
    addRecommendation(recommendations, profile, {
      id: 'reduce-cooking-smoke',
      category: 'Cooking',
      title: 'Reduce cooking smoke at the source',
      action:
        'Prefer lower-smoke cooking methods when practical, avoid overheating oils, and use any available kitchen exhaust.',
      whenToDoIt: 'During meal preparation.',
      whyItHelps:
        'Reducing smoke at its source can limit additional particles in the home when dedicated exhaust is unavailable.',
      effectiveness: 'medium',
      costTier: 'free',
      evidenceNote:
        'Do not ventilate to outdoors during a poor-air period; use the forecast window only when conditions permit.',
    })
  }
  if (['biomass', 'wood', 'coal'].includes(profile.home.cookingFuel)) {
    addRecommendation(recommendations, profile, {
      id: 'solid-fuel-cooking',
      category: 'Cooking',
      title: 'Prioritize safer solid-fuel cooking practices',
      action:
        'Use available exhaust and avoid frying, broiling, or other high-smoke methods during poor outdoor-air periods. If feasible, ask local public-health or energy programs about cleaner cooking options.',
      whenToDoIt: 'Whenever cooking with biomass, wood, or coal.',
      whyItHelps:
        'Solid-fuel combustion and high-smoke cooking can add particles indoors; reducing smoke and improving extraction may lower sources in the room.',
      effectiveness: 'medium',
      costTier: profile.home.budget === 'free only' ? 'free' : 'low',
      evidenceNote:
        'Fuel transitions depend on safe equipment, availability, and local programs. Do not modify appliances outside their instructions.',
    })
  }

  addRecommendation(recommendations, profile, {
    id: 'avoid-indoor-smoke',
    category: 'Smoke and fragrance sources',
    title: 'Keep smoke and strong sprays out of indoor spaces',
    action:
      'Avoid indoor smoking and vaping; when possible, skip incense, candles, and aerosol sprays, especially when outdoor air is poor.',
    whenToDoIt: 'Throughout the day.',
    whyItHelps:
      'These activities can add particles or irritants to indoor air. Removing sources avoids adding to the room’s pollution load.',
    effectiveness: 'high',
    costTier: 'free',
    evidenceNote:
      'No health outcome is guaranteed; reduce exposure in line with local guidance.',
    confidence:
      profile.home.smokeExposure === 'yes' ||
      profile.home.smokeExposure === 'sometimes'
        ? 'high'
        : 'medium',
  })

  addRecommendation(recommendations, profile, {
    id: 'gentle-cleaning',
    category: 'Cleaning',
    title: 'Choose low-dust cleaning',
    action:
      'Use damp dusting or a HEPA-filter vacuum if available; avoid dry dusting during poor outdoor-air periods.',
    whenToDoIt:
      'When cleaning, preferably when household members are not in the room being cleaned.',
    whyItHelps:
      'Damp methods can reduce dust being stirred into the air; a suitable vacuum may capture particles depending on its filter and condition.',
    effectiveness: 'medium',
    costTier: 'free',
    evidenceNote:
      'Use cleaning equipment according to its instructions and avoid adding strong fragrances or sprays.',
  })

  addRecommendation(recommendations, profile, {
    id: 'filter-maintenance',
    category: 'Air purification',
    title: 'Check filter condition',
    action:
      'Check purifier or HVAC filter status and replace or clean it only as directed by the manufacturer.',
    whenToDoIt:
      'Check periodically and whenever the device indicates maintenance is due.',
    whyItHelps:
      'Maintaining filters as directed can help equipment work as intended and avoid using a clogged or unsuitable filter.',
    effectiveness: 'medium',
    costTier: 'free',
    evidenceNote:
      'Do not wash or reuse filters unless the manufacturer explicitly says they are washable.',
  })

  if (
    profile.routine.commuteMode === 'walking' ||
    profile.routine.commuteMode === 'cycling' ||
    profile.members.some((member) => member.spendsOutdoors)
  ) {
    addRecommendation(recommendations, profile, {
      id: 'outdoor-entry-routine',
      category: 'Masks and outdoor entry',
      title: 'Use a simple outdoor-entry routine',
      action:
        'During poor-air periods, remove outdoor shoes at the entrance, change out of dusty outerwear, and close the door promptly.',
      whenToDoIt: 'After necessary outdoor travel or commuting.',
      whyItHelps:
        'These steps may reduce tracked-in dust and particles; they do not clean indoor air by themselves.',
      effectiveness: 'low',
      costTier: 'free',
      evidenceNote:
        'For necessary outdoor travel, follow local official mask guidance. A well-fitting N95/FFP2 may reduce particle inhalation; fit, correct use, and individual suitability matter. Check guidance for children and people with health concerns.',
    })
  } else if (outdoorPoor) {
    addRecommendation(recommendations, profile, {
      id: 'close-entrances',
      category: 'Masks and outdoor entry',
      title: 'Limit outdoor particles entering at the door',
      action:
        'Keep exterior doors closed as much as practical during poor-air periods; remove outdoor shoes at the entrance.',
      whenToDoIt:
        'During high-pollution periods and after necessary trips outside.',
      whyItHelps:
        'Reducing unnecessary door-open time and tracked-in dust can limit one route for outdoor particles to enter.',
      effectiveness: 'low',
      costTier: 'free',
      evidenceNote:
        'Follow any required ventilation and appliance safety instructions.',
    })
  }

  addRecommendation(recommendations, profile, {
    id: 'moisture-control',
    category: 'Moisture and mold prevention',
    title: 'Address dampness promptly',
    action:
      'Clean up small leaks or spills promptly, dry damp areas, and use bathroom or kitchen exhaust when needed. Vent outdoors only when outdoor air and weather permit.',
    whenToDoIt:
      'After spills, leaks, or activities that create indoor moisture.',
    whyItHelps:
      'Keeping materials dry and addressing moisture sources can reduce conditions that support mold growth.',
    effectiveness: 'medium',
    costTier: 'free',
    evidenceNote:
      'For extensive water damage or persistent mold, seek qualified local help; this guidance is not remediation advice.',
  })

  const priorityOrder: Record<IndoorRecommendation['costTier'], number> = {
    free: 0,
    low: 1,
    medium: 2,
  }
  return recommendations.sort(
    (left, right) =>
      priorityOrder[left.costTier] - priorityOrder[right.costTier],
  )
}

function calculateConfidence(
  snapshot: AirQualitySnapshot,
  forecast: ForecastPoint[],
): number {
  const withOutdoorValues = forecast
    .slice(0, 24)
    .filter(
      (point) =>
        point.pm2_5 !== null ||
        point.usAqi !== null ||
        point.europeanAqi !== null,
    ).length
  const hasCurrentValue =
    snapshot.pollutants.pm2_5.value !== null || snapshot.currentAqi !== null
  const score =
    (snapshot.isDemoData ? 10 : 25) +
    Math.round((withOutdoorValues / 24) * 40) +
    (hasCurrentValue ? 10 : 0) +
    15 +
    (forecast.length > 0 ? 10 : 0)
  return Math.max(0, Math.min(100, score))
}

export function createIndoorCoachPlan({
  snapshot,
  forecast,
  profile,
  risk,
  planningTime = new Date(),
}: CoachInput): IndoorCoachPlan {
  const safeVentilationWindow = findVentilationWindow(
    forecast,
    snapshot,
    planningTime,
  )
  const recommendations = getRecommendations(
    snapshot,
    profile,
    safeVentilationWindow,
  )
  const dataLimitations = [
    snapshot.isDemoData
      ? 'Current air-quality values are demo data, not live measurements.'
      : 'Current outdoor air-quality data comes from Open-Meteo and describes outdoor conditions, not indoor air.',
    'Forecast values are estimates and can change; confirm with local official advisories.',
    'AeroSafe has no indoor air-quality sensor data, so it cannot confirm conditions inside your home.',
    'Household profile details are user-provided and may be incomplete or out of date.',
    'Recommendations are general guidance and do not diagnose, treat, or guarantee a health outcome.',
  ]
  if (forecast.length < 24) {
    dataLimitations.push(
      'Fewer than 24 forecast hours were supplied, so the ventilation window may be incomplete.',
    )
  }
  if (snapshot.pollutants.pm2_5.value === null) {
    dataLimitations.push(
      'Current PM2.5 is unavailable; the current outdoor context may be incomplete.',
    )
  }
  if (snapshot.currentAqi === null) {
    dataLimitations.push(
      'Current AQI is unavailable; the current AQI category cannot be confirmed.',
    )
  }
  if (!snapshot.weather || snapshot.weather.temperature === null) {
    dataLimitations.push(
      'Weather context is unavailable; check local conditions before ventilating.',
    )
  }

  return {
    overallIndoorRisk: riskFromProfileAndData(snapshot, profile, risk),
    safeVentilationWindow,
    recommendations,
    checklist: DEFAULT_INDOOR_CHECKLIST,
    dataLimitations,
    confidenceScore: calculateConfidence(snapshot, forecast),
  }
}

export function isIndoorChecklistId(
  value: string,
): value is (typeof INDOOR_CHECKLIST_IDS)[number] {
  return (INDOOR_CHECKLIST_IDS as readonly string[]).includes(value)
}
