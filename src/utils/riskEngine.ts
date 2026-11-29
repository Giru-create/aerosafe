import { RISK_THRESHOLDS, RISK_WEIGHTS } from '../config/riskConfig'
import type { AirQualitySnapshot } from '../types/airQuality'
import type {
  FamilyProfile,
  HouseholdMember,
  RiskAssessment,
  RiskLevel,
} from '../types/profile'

export function getRiskLevel(score: number): RiskLevel {
  if (score >= RISK_THRESHOLDS.highScore) return 'very high'
  if (score >= RISK_THRESHOLDS.moderateScore) return 'high'
  if (score >= RISK_THRESHOLDS.lowScore) return 'moderate'
  return 'low'
}

function memberScore(member: HouseholdMember): number {
  let score = 0
  if (member.ageGroup === 'Child under 5') score += RISK_WEIGHTS.childUnderFive
  if (member.ageGroup === 'Older adult 60+') score += RISK_WEIGHTS.olderAdult
  if (member.healthConditions.includes('pregnancy'))
    score += RISK_WEIGHTS.pregnancy
  if (member.healthConditions.includes('asthma')) score += RISK_WEIGHTS.asthma
  if (member.healthConditions.includes('COPD')) score += RISK_WEIGHTS.copd
  if (member.healthConditions.includes('other lung condition'))
    score += RISK_WEIGHTS.lungCondition
  if (member.healthConditions.includes('heart disease'))
    score += RISK_WEIGHTS.heartDisease
  if (member.healthConditions.includes('allergies'))
    score += RISK_WEIGHTS.allergies
  if (member.outdoorMinutes >= 60) score += RISK_WEIGHTS.outdoorExposureHour
  if (member.outdoorMinutes < 30) score += RISK_WEIGHTS.lowExposure
  return score
}

export function assessFamilyRisk(
  snapshot: AirQualitySnapshot | null,
  profile: FamilyProfile,
  planningTime: Date = new Date(),
): RiskAssessment {
  void planningTime
  if (profile.members.length === 0) {
    return {
      level: 'low',
      score: 0,
      factors: [
        'Complete the household profile to personalize this assessment.',
      ],
      precautions: [
        'Check local official air-quality advisories before planning outdoor time.',
      ],
      highestRiskMember: null,
      explanation:
        'No household members are available for a personalized assessment.',
    }
  }

  let score = 0
  const factors: string[] = []

  const pm25 = snapshot?.pollutants.pm2_5.value ?? null
  if (pm25 !== null) {
    if (pm25 >= RISK_THRESHOLDS.pm25VeryHigh) {
      score += RISK_WEIGHTS.pm25VeryHigh
      factors.push(`PM2.5 is very high at ${pm25.toFixed(1)} µg/m³`)
    } else if (pm25 >= RISK_THRESHOLDS.pm25High) {
      score += RISK_WEIGHTS.pm25High
      factors.push(`PM2.5 is high at ${pm25.toFixed(1)} µg/m³`)
    } else if (pm25 >= RISK_THRESHOLDS.pm25Moderate) {
      score += RISK_WEIGHTS.pm25Moderate
      factors.push(`PM2.5 is elevated at ${pm25.toFixed(1)} µg/m³`)
    }
  }

  const pm10 = snapshot?.pollutants.pm10.value ?? null
  if (pm10 !== null && pm10 >= RISK_THRESHOLDS.pm10Moderate) {
    score += RISK_WEIGHTS.pm10
    factors.push(`PM10 is elevated at ${pm10.toFixed(1)} µg/m³`)
  }
  const no2 = snapshot?.pollutants.nitrogenDioxide.value ?? null
  if (no2 !== null && no2 >= RISK_THRESHOLDS.no2Moderate) {
    score += RISK_WEIGHTS.no2
    factors.push('Nitrogen dioxide is elevated')
  }
  const ozone = snapshot?.pollutants.ozone.value ?? null
  if (ozone !== null && ozone >= RISK_THRESHOLDS.ozoneModerate) {
    score += RISK_WEIGHTS.ozone
    factors.push('Ozone is elevated')
  }

  const aqI = snapshot?.currentAqi ?? null
  if (aqI !== null) {
    if (aqI >= RISK_THRESHOLDS.aqIVeryHigh) {
      score += RISK_WEIGHTS.aqIVeryHigh
      factors.push(`Current AQI is ${aqI}`)
    } else if (aqI >= RISK_THRESHOLDS.aqIHigh) {
      score += RISK_WEIGHTS.aqIHigh
      factors.push(`Current AQI is ${aqI}`)
    } else if (aqI >= RISK_THRESHOLDS.aqIModerate) {
      score += RISK_WEIGHTS.aqIModerate
    }
  }

  for (const member of profile.members) {
    score += memberScore(member)
  }

  if (profile.routine.exercise !== 'none') {
    score += RISK_WEIGHTS.outdoorExercise
    factors.push('Outdoor exercise is planned')
  }
  if (
    profile.routine.commuteMode === 'walking' ||
    profile.routine.commuteMode === 'cycling'
  ) {
    score += RISK_WEIGHTS.activeCommute
    factors.push('Walking or cycling commute increases outdoor exposure')
  }

  if (profile.home.purifierAvailable === 'no') {
    score += RISK_WEIGHTS.noPurifier
    factors.push('No air purifier is available')
  } else if (profile.home.purifierAvailable === 'unsure') {
    score += RISK_WEIGHTS.unsurePurifier
  } else {
    score += RISK_WEIGHTS.purifierAvailable
  }

  if (['biomass', 'wood', 'coal'].includes(profile.home.cookingFuel)) {
    const weight =
      profile.home.cookingFuel === 'biomass'
        ? RISK_WEIGHTS.biomassCooking
        : RISK_WEIGHTS.woodCoalCooking
    score += weight
    factors.push('Cooking fuel may contribute to indoor smoke')
  }
  if (profile.home.smokeExposure === 'yes') {
    score += RISK_WEIGHTS.smokeExposureYes
    factors.push('Regular tobacco smoke or incense exposure')
  } else if (profile.home.smokeExposure === 'sometimes') {
    score += RISK_WEIGHTS.smokeExposureSometimes
  }
  if (profile.routine.commuteMode === 'work from home') {
    score += RISK_WEIGHTS.workFromHome
  }

  score = Math.max(0, Math.min(100, score))
  const ranked = [...profile.members].sort(
    (a, b) => memberScore(b) - memberScore(a),
  )
  const highestRiskMember = ranked[0] ?? null
  const precautions: string[] = []

  if (snapshot?.isDemoData)
    precautions.push(
      'Treat this precautionary plan as a demo estimate until live air-quality data is available.',
    )
  if (score >= RISK_THRESHOLDS.moderateScore)
    precautions.push(
      'Check official local advisories and shorten or reschedule unnecessary outdoor time.',
    )
  if (profile.routine.exercise !== 'none')
    precautions.push(
      'Consider moving exercise indoors or to a lower-pollution time window.',
    )
  if (profile.home.purifierAvailable === 'yes')
    precautions.push(
      'Use the purifier in the room where household members spend the most time, following its instructions.',
    )
  else
    precautions.push(
      'If affordable, reduce indoor exposure with a sealed-clean room or a properly sized purifier; keep windows closed when outdoor air is poor.',
    )
  precautions.push(
    'Follow local official guidance and consult a qualified healthcare professional for personal medical decisions.',
  )

  const level = getRiskLevel(score)
  return {
    level,
    score,
    factors:
      factors.length > 0
        ? factors
        : ['No major current exposure factors are identified'],
    precautions,
    highestRiskMember,
    explanation: `The ${level} assessment combines current air data with household vulnerability, outdoor exposure, commute, and home environment. It is a planning aid, not a health diagnosis.`,
  }
}
