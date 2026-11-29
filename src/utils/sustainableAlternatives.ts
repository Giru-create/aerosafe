import { getAQICategory } from './aqi'
import { RISK_THRESHOLDS } from '../config/riskConfig'
import type { AirQualitySnapshot, ForecastPoint } from '../types/airQuality'
import type {
  Feasibility,
  RoutineDetails,
  SafeOutdoorWindow,
  SustainableOption,
  SustainablePlan,
  SustainablePlanInput,
  SustainableRecommendation,
} from '../types/sustainableAlternatives'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import {
  estimateEmissionsChange,
  normalizeCommuteMode,
  preferredOptions,
  type EmissionsMode,
} from './emissions'

const vulnerableAgeGroups = new Set(['Child under 5', 'Older adult 60+'])
const vulnerableConditions = new Set([
  'asthma',
  'COPD',
  'other lung condition',
  'heart disease',
  'pregnancy',
])

function hasHigherSensitivity(
  profile: FamilyProfile | null,
  risk: RiskAssessment | null,
): boolean {
  return Boolean(
    risk?.level === 'high' ||
    risk?.level === 'very high' ||
    profile?.members.some(
      (member) =>
        vulnerableAgeGroups.has(member.ageGroup) ||
        member.healthConditions.some((condition) =>
          vulnerableConditions.has(condition),
        ),
    ),
  )
}

function localForecastKey(value: string, timezone: string): string | null {
  const explicitOffset = /Z$|[+-]\d\d:\d\d$/.test(value)
  if (!explicitOffset) {
    const match = /^(\d{4}-\d{2}-\d{2}T\d{2}):\d{2}/.exec(value)
    return match?.[1] ? `${match[1]}:00` : null
  }
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)
    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value
    const year = part('year')
    const month = part('month')
    const day = part('day')
    const hour = part('hour')
    return year && month && day && hour
      ? `${year}-${month}-${day}T${hour}:00`
      : null
  } catch {
    return null
  }
}

function planningKey(date: Date, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)
    const part = (type: string) =>
      parts.find((item) => item.type === type)?.value
    const rounded = new Date(
      Date.UTC(
        Number(part('year')),
        Number(part('month')) - 1,
        Number(part('day')),
        Number(part('hour')),
        Number(part('minute')),
      ),
    )
    if (Number(part('minute')) > 0)
      rounded.setUTCHours(rounded.getUTCHours() + 1)
    return rounded.toISOString().slice(0, 13) + ':00'
  } catch {
    return date.toISOString().slice(0, 13) + ':00'
  }
}

function addLocalHours(value: string, hours: number): string {
  const date = new Date(`${value}:00Z`)
  date.setUTCHours(date.getUTCHours() + hours)
  return date.toISOString().slice(0, 16)
}

function pointIsAcceptable(point: ForecastPoint, sensitive: boolean): boolean {
  const hasPm = point.pm2_5 !== null && Number.isFinite(point.pm2_5)
  const hasAqi = point.usAqi !== null || point.europeanAqi !== null
  if (!hasPm && !hasAqi) return false
  const pmLimit = sensitive ? 15 : RISK_THRESHOLDS.pm25Moderate
  const aqiLimit =
    point.usAqi !== null ? (sensitive ? 50 : 100) : sensitive ? 20 : 40
  return (
    (!hasPm || point.pm2_5! < pmLimit) &&
    (!hasAqi || (point.usAqi ?? point.europeanAqi!) <= aqiLimit)
  )
}

export function isCurrentOutdoorAirPoor(
  snapshot: AirQualitySnapshot | null,
): boolean {
  if (!snapshot) return true
  return (
    snapshot.category === 'Unhealthy for Sensitive Groups' ||
    snapshot.category === 'Unhealthy' ||
    snapshot.category === 'Very Unhealthy' ||
    snapshot.category === 'Hazardous' ||
    (snapshot.currentAqi !== null &&
      snapshot.currentAqi >= RISK_THRESHOLDS.aqIHigh) ||
    (snapshot.pollutants.pm2_5.value !== null &&
      snapshot.pollutants.pm2_5.value >= RISK_THRESHOLDS.pm25Moderate)
  )
}

export function findSafeOutdoorWindow(
  forecast: ForecastPoint[],
  snapshot: AirQualitySnapshot | null,
  profile: FamilyProfile | null,
  risk: RiskAssessment | null,
  planningTime: Date = new Date(),
): SafeOutdoorWindow | null {
  if (!snapshot || snapshot.isDemoData) return null
  const timezone = snapshot.timezone || 'UTC'
  const from = planningKey(planningTime, timezone)
  const until = addLocalHours(from, 24)
  const sensitive = hasHigherSensitivity(profile, risk)
  const candidates = forecast
    .map((point) => ({ point, key: localForecastKey(point.time, timezone) }))
    .filter(
      (item): item is { point: ForecastPoint; key: string } =>
        item.key !== null &&
        item.key >= from &&
        item.key < until &&
        pointIsAcceptable(item.point, sensitive),
    )
  if (candidates.length === 0) return null

  const best = candidates.reduce((selected, candidate) => {
    const score = (point: ForecastPoint) =>
      point.pm2_5 ??
      point.usAqi ??
      point.europeanAqi ??
      Number.POSITIVE_INFINITY
    return score(candidate.point) < score(selected.point) ? candidate : selected
  })
  const aqi = best.point.usAqi ?? best.point.europeanAqi
  return {
    start: best.key,
    end: addLocalHours(best.key, 1),
    pm2_5: best.point.pm2_5,
    aqi,
    category:
      aqi === null
        ? null
        : getAQICategory(aqi, best.point.usAqi !== null ? 'us' : 'european'),
    isAcceptable: true,
    confidence:
      candidates.length >= 4
        ? 'high'
        : candidates.length >= 2
          ? 'medium'
          : 'low',
    reason: sensitive
      ? 'This is the lowest-pollution available forecast period that also meets a more cautious planning screen for the household profile. It is not a guarantee of safe air.'
      : 'This is the lowest-pollution available forecast period that meets AeroSafe’s conservative planning screen. Route, traffic, duration, and local advisories still matter.',
  }
}

function commuteLabel(mode: string | undefined): string {
  if (!mode) return 'Not provided'
  return mode
}

function optionLabel(option: SustainableOption): string {
  switch (option) {
    case 'public-transport':
      return 'Public transport'
    case 'carpool':
      return 'Carpool or shared ride'
    case 'electric-vehicle':
      return 'Electric vehicle or two-wheeler'
    case 'walking':
      return 'Walking'
    case 'cycling':
      return 'Cycling'
    case 'remote':
      return 'Remote work or class'
  }
}

function modeForOption(option: SustainableOption): EmissionsMode {
  return option
}

function modeIsOutdoor(option: SustainableOption): boolean {
  return option === 'walking' || option === 'cycling'
}

function outdoorActivitySafe(
  snapshot: AirQualitySnapshot | null,
  window: SafeOutdoorWindow | null,
): boolean {
  if (!snapshot || snapshot.isDemoData || !window) return false
  return (
    !isCurrentOutdoorAirPoor(snapshot) &&
    (window.pm2_5 === null || window.pm2_5 < RISK_THRESHOLDS.pm25Moderate)
  )
}

function getOptions(
  profile: FamilyProfile | null,
  routine: RoutineDetails,
): SustainableOption[] {
  return [
    ...new Set([...preferredOptions(profile), ...routine.availableOptions]),
  ]
}

function buildRecommendation(
  option: SustainableOption,
  input: SustainablePlanInput,
  window: SafeOutdoorWindow | null,
  outdoorAllowed: boolean,
): SustainableRecommendation {
  const currentMode = normalizeCommuteMode(input.profile?.routine.commuteMode)
  const estimate = estimateEmissionsChange(
    input.routine.roundTripDistanceKm,
    currentMode,
    modeForOption(option),
  )
  const currentOutdoor =
    input.routine.commuteOutdoorMinutes !== null &&
    input.routine.commuteOutdoorMinutes > 0
  const isOutdoor = modeIsOutdoor(option)
  const unsafe = isOutdoor && !outdoorAllowed
  const exposureImpact = unsafe
    ? 'unsafe'
    : isOutdoor
      ? currentOutdoor && input.profile?.routine.commuteMode === option
        ? 'lower'
        : 'higher'
      : (input.profile?.routine.commuteMode === 'walking' ||
            input.profile?.routine.commuteMode === 'cycling') &&
          currentOutdoor
        ? 'lower'
        : 'similar'
  const method =
    input.routine.roundTripDistanceKm === null
      ? 'Approximate CO₂ estimate unavailable: enter a round-trip distance to calculate an illustrative comparison.'
      : estimate
        ? `Approximate one-day estimate for ${input.routine.roundTripDistanceKm} km round trip using generic per-passenger factors; actual results vary by vehicle, occupancy, fuel or electricity mix, route, and local transit.`
        : 'Approximate CO₂ comparison unavailable for the current commute mode or selected alternative.'
  const tradeoffByOption: Record<SustainableOption, string> = {
    'public-transport':
      'Service, route, access travel, crowding, fare, and ventilation vary by location and time.',
    carpool:
      'Requires coordinating a shared trip; detours and passenger count affect emissions and travel time.',
    'electric-vehicle':
      'Availability, charging, electricity mix, purchase or rental cost, and route affect feasibility and emissions.',
    walking:
      'Traffic, route, duration, exertion, and outdoor air can change exposure; use only the identified lower-pollution period.',
    cycling:
      'Traffic, route, duration, exertion, and outdoor air can change exposure; use only the identified lower-pollution period.',
    remote:
      'Only where work, school, and household responsibilities allow; the commute is avoided for that day.',
  }
  let action = ''
  let whyItHelps = ''
  const category: SustainableRecommendation['category'] = 'transport'
  let bestTimeWindow =
    'For the planned commute, if this option is available and practical.'

  if (isOutdoor && unsafe) {
    action =
      window && input.snapshot && !input.snapshot.isDemoData
        ? `Warning: current outdoor conditions are poor; do not choose ${option} now. The forecast shows a comparatively lower period at ${window.start.slice(11, 16)}–${window.end.slice(11, 16)}, but use an indoor or motorized alternative unless conditions at that time and local advisories allow outdoor activity.`
        : `Warning: do not choose ${option} for outdoor travel or exercise under the supplied conditions. Use an indoor option, reschedule, or choose an available motorized alternative; check official local advisories.`
    whyItHelps = `No acceptable live forecast window was identified, the current data is demo-only, or current conditions are poor. Outdoor exposure depends on route, traffic, duration, intensity, and mask use.`
    bestTimeWindow =
      window && input.snapshot && !input.snapshot.isDemoData
        ? `Forecast lower period ${window.start.slice(11, 16)}–${window.end.slice(11, 16)}; not a safety guarantee.`
        : 'No acceptable outdoor window identified from current live data.'
  } else if (isOutdoor && window) {
    action = `If the trip is optional and local advisories allow it, consider ${option} between ${window.start.slice(11, 16)} and ${window.end.slice(11, 16)} local time. If conditions worsen, use an indoor or motorized alternative.`
    whyItHelps =
      'The selected period has comparatively lower forecast pollution. Walking or cycling still involves outdoor exposure; traffic, route, duration, intensity, and mask use can affect exposure.'
    bestTimeWindow = `${window.start.slice(11, 16)}–${window.end.slice(11, 16)} local forecast window; verify current conditions before leaving.`
  } else if (option === 'public-transport') {
    action =
      'Use bus, metro, or train for a commute when a suitable service is available; allow for access travel to and from stops.'
    whyItHelps =
      'Shared passenger transport may reduce estimated per-person travel emissions compared with a solo car trip, depending on service, occupancy, distance, and access travel.'
  } else if (option === 'carpool') {
    action =
      'Coordinate a shared ride for the commute or school pickup when schedules and household needs align.'
    whyItHelps =
      'Sharing a vehicle can reduce per-person trip emissions and may avoid multiple separate vehicle trips; actual benefit depends on occupancy and detours.'
  } else if (option === 'electric-vehicle') {
    action =
      'Consider an available electric vehicle or two-wheeler for a necessary trip if charging, cost, and access make it practical.'
    whyItHelps =
      'An electric vehicle has no tailpipe emissions during use; lifecycle emissions depend on electricity generation, vehicle production, and trip details.'
  } else if (option === 'remote') {
    action =
      'If work or class permits, handle the day remotely to avoid the commute.'
    whyItHelps =
      'Avoiding a commute can reduce that trip’s estimated emissions and time spent in transit; it depends on work, school, and household feasibility.'
  }

  return {
    id: `transport-${option}`,
    title: optionLabel(option),
    category,
    action,
    whyItHelps: `${whyItHelps} ${method}`,
    feasibility: isOutdoor
      ? unsafe
        ? 'difficult'
        : 'easy'
      : option === 'electric-vehicle'
        ? 'difficult'
        : 'moderate',
    costTier:
      option === 'walking' || option === 'cycling' || option === 'remote'
        ? 'free'
        : option === 'electric-vehicle'
          ? 'medium'
          : 'low',
    exposureImpact,
    emissionImpact: estimate?.impact ?? 'unknown',
    ...(estimate && estimate.savedKg > 0
      ? { estimatedCO2SavedKg: estimate.savedKg }
      : {}),
    bestTimeWindow,
    tradeoffs: tradeoffByOption[option],
    confidence: estimate && window ? 'medium' : 'low',
  }
}

function createRoutineComparison(
  input: SustainablePlanInput,
  options: SustainableOption[],
  window: SafeOutdoorWindow | null,
  outdoorAllowed: boolean,
): SustainablePlan['routineComparison'] {
  const currentMode = normalizeCommuteMode(input.profile?.routine.commuteMode)
  const currentLabel = commuteLabel(input.profile?.routine.commuteMode)
  const viableOptions = options.filter(
    (option) => !modeIsOutdoor(option) || outdoorAllowed,
  )
  const ranked = viableOptions
    .map((option) => ({
      option,
      estimate: estimateEmissionsChange(
        input.routine.roundTripDistanceKm,
        currentMode,
        modeForOption(option),
      ),
    }))
    .sort((a, b) => {
      const impactRank = (option: SustainableOption) => {
        const recommendation = input.snapshot
          ? buildRecommendation(option, input, window, outdoorAllowed)
          : null
        if (recommendation?.exposureImpact === 'lower') return 0
        if (
          recommendation?.exposureImpact === 'higher' ||
          recommendation?.exposureImpact === 'unsafe'
        )
          return 2
        return 1
      }
      const impactDifference = impactRank(a.option) - impactRank(b.option)
      if (impactDifference !== 0) return impactDifference
      if (a.estimate && b.estimate)
        return b.estimate.savedKg - a.estimate.savedKg
      if (a.estimate) return -1
      if (b.estimate) return 1
      return 0
    })
  const nonHigherExposure = ranked.filter((item) => {
    const recommendation = input.snapshot
      ? buildRecommendation(item.option, input, window, outdoorAllowed)
      : null
    return (
      recommendation?.exposureImpact !== 'higher' &&
      recommendation?.exposureImpact !== 'unsafe'
    )
  })
  const bestImprovement = nonHigherExposure.find(
    (item) => item.estimate && item.estimate.savedKg > 0.01,
  )
  const sameModeAtLowerExposure = nonHigherExposure.find((item) => {
    if (!item.estimate || item.estimate.savedKg < -0.01) return false
    return input.snapshot
      ? buildRecommendation(item.option, input, window, outdoorAllowed)
          .exposureImpact === 'lower'
      : false
  })
  const recommended =
    bestImprovement ??
    sameModeAtLowerExposure ??
    (nonHigherExposure.some((item) => item.estimate)
      ? undefined
      : nonHigherExposure[0])
  const tripsAvoided =
    input.routine.separateErrandTripsToday !== null &&
    input.routine.separateErrandTripsToday > 1
      ? input.routine.separateErrandTripsToday - 1
      : input.routine.separateErrandTripsToday === 1
        ? 0
        : null
  const outdoorIsRecommended = recommended
    ? modeIsOutdoor(recommended.option)
    : currentMode === 'walking' || currentMode === 'cycling'
  const recommendedMode = recommended
    ? optionLabel(recommended.option)
    : currentLabel
  const exposureChange = !recommended
    ? 'No selected alternative offered a clear emissions improvement without a higher outdoor-exposure category; keep the current routine or review the tradeoffs for a necessary trip.'
    : modeIsOutdoor(recommended.option) && !outdoorAllowed
      ? 'Outdoor travel is not recommended under the supplied conditions.'
      : recommended.option === 'remote'
        ? 'Remote work or class avoids the commute outdoors if it is feasible.'
        : modeIsOutdoor(recommended.option)
          ? 'Outdoor exposure depends on the selected lower-pollution period, route, traffic, duration, and intensity.'
          : currentMode === 'walking' || currentMode === 'cycling'
            ? 'A motorized option may reduce time outdoors, but in-vehicle exposure and access travel vary.'
            : 'A reliable exposure difference cannot be calculated from the supplied data.'
  const safeWindowText = window
    ? `Lower-pollution forecast window: ${window.start}–${window.end} local time.`
    : 'No acceptable outdoor window identified; prefer indoor activity or postpone optional outdoor travel.'

  return {
    currentCommuteMode: currentLabel,
    currentCommuteDuration: input.profile?.routine.commuteTime ?? null,
    currentOutdoorMinutes: input.routine.commuteOutdoorMinutes,
    recommendedCommuteMode: recommendedMode,
    recommendedOutdoorMinutes:
      recommended?.option === 'remote'
        ? 0
        : outdoorIsRecommended &&
            ((recommended?.option === 'walking' &&
              input.profile?.routine.commuteMode === 'walking') ||
              (recommended?.option === 'cycling' &&
                input.profile?.routine.commuteMode === 'cycling'))
          ? input.routine.commuteOutdoorMinutes
          : null,
    estimatedExposureChange: exposureChange,
    estimatedCO2SavedKg:
      recommended?.estimate && recommended.estimate.savedKg > 0
        ? recommended.estimate.savedKg
        : null,
    tripsCombinedOrAvoided: tripsAvoided,
    feasibility: recommended
      ? 'moderate'
      : options.length > 0
        ? 'difficult'
        : 'moderate',
    tradeoffs: recommended
      ? `${optionLabel(recommended.option)}: depends on local availability and schedule. ${safeWindowText}`
      : 'No alternate transport option was selected. You can still reduce idling and combine errands where practical.',
    confidence:
      input.snapshot &&
      !input.snapshot.isDemoData &&
      input.routine.roundTripDistanceKm !== null
        ? 'medium'
        : 'low',
  }
}

function makeRecommendations(
  input: SustainablePlanInput,
  window: SafeOutdoorWindow | null,
  options: SustainableOption[],
): SustainableRecommendation[] {
  const outdoorAllowed = outdoorActivitySafe(input.snapshot, window)
  const recommendations = options.map((option) =>
    buildRecommendation(option, input, window, outdoorAllowed),
  )
  const add = (recommendation: SustainableRecommendation) =>
    recommendations.push(recommendation)
  const sensitiveHousehold = hasHigherSensitivity(input.profile, input.risk)
  const poorAir =
    !input.snapshot ||
    input.snapshot.isDemoData ||
    input.snapshot.category === 'Unhealthy for Sensitive Groups' ||
    input.snapshot.category === 'Unhealthy' ||
    input.snapshot.category === 'Very Unhealthy' ||
    input.snapshot.category === 'Hazardous' ||
    (input.snapshot.currentAqi !== null && input.snapshot.currentAqi > 100) ||
    (input.snapshot.pollutants.pm2_5.value !== null &&
      input.snapshot.pollutants.pm2_5.value >= RISK_THRESHOLDS.pm25Moderate)

  add({
    id: 'combine-errands',
    title: 'Combine nearby errands',
    category: 'errands',
    action: poorAir
      ? 'If errands are necessary, group nearby stops into one trip to avoid repeat journeys; postpone optional outdoor errands while conditions are poor. Use delivery only if it does not create an extra dedicated trip.'
      : 'Group nearby errands into one outing or delivery where practical, and avoid unnecessary repeat trips.',
    whyItHelps:
      'Fewer separate vehicle trips may reduce travel emissions. Choose delivery only when it does not create an extra dedicated trip.',
    feasibility:
      input.routine.separateErrandTripsToday !== null &&
      input.routine.separateErrandTripsToday > 1
        ? 'easy'
        : 'moderate',
    costTier: 'free',
    exposureImpact: poorAir ? 'lower' : 'similar',
    emissionImpact:
      input.routine.separateErrandTripsToday !== null &&
      input.routine.separateErrandTripsToday > 1
        ? 'lower'
        : 'unknown',
    bestTimeWindow: poorAir
      ? 'If necessary, schedule one short outing in a lower-pollution period; no acceptable window may be available.'
      : 'Combine with an already planned trip when convenient.',
    tradeoffs:
      'Opening hours, accessibility, delivery practices, and household schedules may limit combining trips.',
    confidence:
      input.routine.separateErrandTripsToday !== null ? 'medium' : 'low',
  })

  add({
    id: 'avoid-idling',
    title: 'Avoid unnecessary idling',
    category: 'transport',
    action:
      'Switch off the engine during waits at pickup and drop-off when safe and permitted.',
    whyItHelps:
      'Reducing idling can avoid unnecessary fuel use and nearby tailpipe emissions; follow vehicle and traffic-safety guidance.',
    feasibility: 'easy',
    costTier: 'free',
    exposureImpact: 'lower',
    emissionImpact: 'lower',
    bestTimeWindow: 'At pickup, drop-off, and other stationary waits.',
    tradeoffs:
      'Do not switch off the engine where doing so would create a safety, accessibility, or temperature risk.',
    confidence: 'medium',
  })

  add({
    id: 'off-peak-travel',
    title: 'Consider a flexible travel time',
    category: 'transport',
    action: window
      ? `If your schedule allows and local traffic conditions support it, consider a necessary trip during the lower-pollution forecast period around ${window.start.slice(11, 16)} local time.`
      : 'If the trip is optional, consider postponing it; no acceptable outdoor window was identified. For necessary travel, follow local advisories.',
    whyItHelps:
      'A lower-pollution forecast period may reduce outdoor exposure compared with a poorer period, but AeroSafe does not have live traffic, route, or transit-service data.',
    feasibility: 'moderate',
    costTier: 'free',
    exposureImpact: window ? 'lower' : 'unknown',
    emissionImpact: 'unknown',
    bestTimeWindow: window
      ? `${window.start}–${window.end} local forecast time, if schedule and local guidance permit.`
      : 'No acceptable outdoor window identified.',
    tradeoffs:
      'Work, school, service hours, congestion, and local conditions may make a time shift impractical; lower pollution is not guaranteed.',
    confidence: window?.confidence ?? 'low',
  })

  add({
    id: 'lower-pollution-activity-window',
    title: 'Time outdoor activity cautiously',
    category: 'exercise',
    action:
      outdoorAllowed && window
        ? `${sensitiveHousehold ? 'Extra caution: the household profile indicates members who may be more sensitive to air pollution. ' : ''}If needed, keep optional outdoor activity brief and consider ${window.start.slice(11, 16)}–${window.end.slice(11, 16)} local time; choose indoors if conditions change.`
        : `${sensitiveHousehold ? 'Extra caution for household members who may be more sensitive to air pollution. ' : ''}Warning: do not plan optional outdoor walking, cycling, or exercise from this forecast. Choose an indoor activity or postpone, and follow official local advisories.`,
    whyItHelps:
      window?.reason ??
      'No acceptable live forecast window was identified, so AeroSafe cannot recommend outdoor activity. Current readings, route, traffic, duration, intensity, and mask use affect exposure.',
    feasibility: window ? 'moderate' : 'difficult',
    costTier: 'free',
    exposureImpact: outdoorAllowed ? 'lower' : 'unsafe',
    emissionImpact: 'similar',
    bestTimeWindow: window
      ? `${window.start}–${window.end} local time; confirm conditions before leaving.`
      : 'No acceptable outdoor window identified.',
    tradeoffs:
      'Forecasts are estimates; traffic, route, duration, exertion, local conditions, and official advisories must guide the final choice.',
    confidence: window?.confidence ?? 'low',
  })

  if (
    input.profile?.home.cookingFuel &&
    ['biomass', 'wood', 'coal'].includes(input.profile.home.cookingFuel)
  ) {
    add({
      id: 'cleaner-cooking',
      title: 'Explore a cleaner cooking option',
      category: 'cooking',
      action:
        'If feasible, ask local public-health or energy programs about cleaner-fuel or electric-cooking options; use available exhaust while cooking.',
      whyItHelps:
        'Cleaner fuels and electric cooking can reduce household combustion emissions compared with solid fuels; outcomes depend on the appliance, energy supply, ventilation, and use.',
      feasibility: 'moderate',
      costTier: 'medium',
      exposureImpact: 'lower',
      emissionImpact: 'lower',
      bestTimeWindow:
        'Explore options when convenient; use exhaust during cooking.',
      tradeoffs:
        'Upfront cost, fuel reliability, electricity access, and local support programs vary.',
      confidence: 'medium',
    })
  }

  add({
    id: 'community-travel',
    title: 'Coordinate a community trip',
    category: 'community',
    action:
      'Consider a shared school pickup, office carpool, or grouped neighborhood errand with people you already coordinate with.',
    whyItHelps:
      'Coordinating existing trips may reduce duplicate vehicle journeys. Do not share personal contact details or exact addresses through AeroSafe.',
    feasibility: 'moderate',
    costTier: 'free',
    exposureImpact: 'similar',
    emissionImpact: 'lower',
    bestTimeWindow: 'Coordinate ahead of the next planned trip.',
    tradeoffs:
      'Requires agreement, compatible schedules, and accessible pickup arrangements.',
    confidence: 'low',
  })

  add({
    id: 'household-energy',
    title: 'Reduce avoidable household energy use',
    category: 'household',
    action:
      'Switch off lights and appliances when not needed, and use efficient settings that suit your household.',
    whyItHelps:
      'Reducing avoidable energy demand may lower indirect emissions; the effect depends on the local electricity mix and appliance use.',
    feasibility: 'easy',
    costTier: 'free',
    exposureImpact: 'similar',
    emissionImpact: 'lower',
    bestTimeWindow: 'Whenever convenient at home.',
    tradeoffs:
      'Keep essential equipment and comfortable, safe temperature settings operating as needed.',
    confidence: 'low',
  })

  return recommendations
}

function scoreFeasibility(
  recommendations: SustainableRecommendation[],
): Feasibility {
  const selectedTransport = recommendations.filter((item) =>
    item.id.startsWith('transport-'),
  )
  if (selectedTransport.length === 0) return 'moderate'
  const usable = selectedTransport.filter(
    (item) => item.exposureImpact !== 'unsafe',
  )
  if (usable.length === 0) return 'difficult'
  return usable.some((item) => item.feasibility === 'easy')
    ? 'easy'
    : 'moderate'
}

function confidenceScore(input: SustainablePlanInput): number {
  let score = 80
  if (!input.snapshot) score -= 30
  else {
    if (input.snapshot.isDemoData) score -= 25
    if (
      input.snapshot.pollutants.pm2_5.value === null &&
      input.snapshot.currentAqi === null
    )
      score -= 20
  }
  if (!input.profile) score -= 15
  const usableForecast = input.forecast.filter(
    (point) =>
      point.pm2_5 !== null ||
      point.usAqi !== null ||
      point.europeanAqi !== null,
  ).length
  if (usableForecast < 3) score -= 20
  if (input.routine.roundTripDistanceKm === null) score -= 5
  return Math.max(0, Math.min(100, score))
}

export function createSustainablePlan(
  input: SustainablePlanInput,
): SustainablePlan {
  const planningTime = input.planningTime ?? new Date()
  const window = findSafeOutdoorWindow(
    input.forecast,
    input.snapshot,
    input.profile,
    input.risk,
    planningTime,
  )
  const options = getOptions(input.profile, input.routine)
  const recommendations = makeRecommendations(input, window, options)
  const routineComparison = createRoutineComparison(
    input,
    options,
    window,
    outdoorActivitySafe(input.snapshot, window),
  )
  const savedKg = routineComparison.estimatedCO2SavedKg
  const tripsAvoided = routineComparison.tripsCombinedOrAvoided
  const limitations = [
    input.snapshot?.isDemoData
      ? 'Current air-quality values are demo data, not live readings; do not use them to approve outdoor activity.'
      : 'Current outdoor air-quality data is supplied by Open-Meteo and is not an indoor or route-level measurement.',
    'Forecast values are estimates. Check local official air-quality advisories before changing travel or outdoor plans.',
    'Exposure depends on route, traffic, duration, intensity, indoor ventilation, and mask use; AeroSafe cannot calculate personal exposure.',
    'Outdoor activity screening uses conservative AeroSafe planning heuristics, not universal safety or medical thresholds; local official guidance takes precedence.',
    'CO₂ figures use generic illustrative factors and a user-entered round-trip distance. They are approximate, exclude full lifecycle effects, and are not local vehicle or transit measurements.',
    input.routine.roundTripDistanceKm === null
      ? 'No commute distance was entered, so AeroSafe does not estimate numeric CO₂ savings.'
      : 'Transport emissions vary by vehicle, occupancy, fuel or electricity mix, route, and local transit service.',
    !input.profile
      ? 'No Family Profile is available; recommendations are general and not household-personalized.'
      : 'Household profile and routines are user-provided; AeroSafe does not verify availability, health details, or schedules.',
  ]
  const outdoorUnsafe = !outdoorActivitySafe(input.snapshot, window)
  return {
    overallFeasibility: scoreFeasibility(recommendations),
    safeOutdoorWindow: window,
    recommendations,
    routineComparison,
    estimatedImpact: {
      estimatedCO2SavedKg: savedKg,
      emissionAssumptions:
        'Approximate one-day round-trip passenger-kilometre estimates apply the same user-entered distance to both modes and use generic factors: solo car 0.192, public transport 0.060, carpool 0.096, electric vehicle 0.052, bus 0.089, rail 0.035, and motorcycle 0.102 kg CO₂e per passenger-km. Walking/cycling/remote use zero operational travel emissions; lifecycle effects are excluded.',
      exposureSummary: outdoorUnsafe
        ? 'No outdoor activity is recommended from the supplied conditions; choose indoor activity, reschedule, or follow official local advice.'
        : 'A lower-pollution forecast period is available, but this is not a guarantee of safe air or lower personal exposure.',
      tripsCombinedOrAvoided: tripsAvoided,
    },
    communityActions: [
      'Arrange a shared school pickup or office carpool only with people you already coordinate with.',
      'Combine nearby errands to reduce repeat trips where schedules and accessibility allow.',
      'Support public transport use and share local service information without posting personal contact details or home addresses.',
      'Avoid unnecessary idling during pickup and drop-off when it is safe to do so.',
      'Encourage a school, workplace, or neighborhood group to discuss voluntary commute coordination or local clean-air awareness.',
    ],
    dataLimitations: limitations,
    confidenceScore: confidenceScore(input),
  }
}
