import type { AirQualitySnapshot, ForecastPoint } from './airQuality'
import type { FamilyProfile, RiskAssessment } from './profile'

export const SUSTAINABLE_OPTIONS = [
  'public-transport',
  'carpool',
  'electric-vehicle',
  'walking',
  'cycling',
  'remote',
] as const

export type SustainableOption = (typeof SUSTAINABLE_OPTIONS)[number]
export type Feasibility = 'easy' | 'moderate' | 'difficult'
export type ImpactDirection = 'lower' | 'similar' | 'higher' | 'unknown'
export type RecommendationCategory =
  'transport' | 'errands' | 'exercise' | 'cooking' | 'household' | 'community'

export type RoutineDetails = {
  roundTripDistanceKm: number | null
  commuteOutdoorMinutes: number | null
  separateErrandTripsToday: number | null
  availableOptions: SustainableOption[]
}

export type SafeOutdoorWindow = {
  start: string
  end: string
  pm2_5: number | null
  aqi: number | null
  category: string | null
  isAcceptable: true
  confidence: 'low' | 'medium' | 'high'
  reason: string
}

export type SustainableRecommendation = {
  id: string
  title: string
  category: RecommendationCategory
  action: string
  whyItHelps: string
  feasibility: Feasibility
  costTier: 'free' | 'low' | 'medium'
  exposureImpact: ImpactDirection | 'unsafe'
  emissionImpact: ImpactDirection
  estimatedCO2SavedKg?: number
  bestTimeWindow: string
  tradeoffs: string
  confidence: 'low' | 'medium' | 'high'
}

export type RoutineComparison = {
  currentCommuteMode: string
  currentCommuteDuration: string | null
  currentOutdoorMinutes: number | null
  recommendedCommuteMode: string
  recommendedOutdoorMinutes: number | null
  estimatedExposureChange: string
  estimatedCO2SavedKg: number | null
  tripsCombinedOrAvoided: number | null
  feasibility: Feasibility
  tradeoffs: string
  confidence: 'low' | 'medium' | 'high'
}

export type SustainablePlan = {
  overallFeasibility: Feasibility
  safeOutdoorWindow: SafeOutdoorWindow | null
  recommendations: SustainableRecommendation[]
  routineComparison: RoutineComparison
  estimatedImpact: {
    estimatedCO2SavedKg: number | null
    emissionAssumptions: string
    exposureSummary: string
    tripsCombinedOrAvoided: number | null
  }
  communityActions: string[]
  dataLimitations: string[]
  confidenceScore: number
}

export type SustainablePlanInput = {
  snapshot: AirQualitySnapshot | null
  forecast: ForecastPoint[]
  profile: FamilyProfile | null
  risk: RiskAssessment | null
  routine: RoutineDetails
  planningTime?: Date
}
