import type { AQICategory } from './airQuality'

export type IndoorRiskLevel = 'low' | 'moderate' | 'high' | 'very high'

export type IndoorRecommendationCategory =
  | 'Ventilation'
  | 'Air purification'
  | 'Cooking'
  | 'Cleaning'
  | 'Sleep'
  | 'Masks and outdoor entry'
  | 'Moisture and mold prevention'
  | 'Smoke and fragrance sources'

export type IndoorRecommendation = {
  id: string
  category: IndoorRecommendationCategory
  title: string
  action: string
  whenToDoIt: string
  whyItHelps: string
  effectiveness: 'low' | 'medium' | 'high'
  costTier: 'free' | 'low' | 'medium'
  evidenceNote: string
  appliesTo: string[]
  confidence: 'low' | 'medium' | 'high'
}

export type SafeVentilationWindow = {
  start: string | null
  end: string | null
  pm2_5: number | null
  aqi: number | null
  category: AQICategory | null
  recommendation: string
  reason: string
  confidence: 'low' | 'medium' | 'high'
}

export const INDOOR_CHECKLIST_IDS = [
  'check-air-quality',
  'run-purifier',
  'use-kitchen-exhaust',
  'avoid-indoor-smoke',
  'close-windows',
  'ventilate-window',
  'clean-damp-or-hepa',
  'check-filter',
  'close-bedroom-door',
  'remove-outdoor-shoes',
] as const

export type IndoorChecklistId = (typeof INDOOR_CHECKLIST_IDS)[number]

export type IndoorChecklistItem = {
  id: IndoorChecklistId
  label: string
}

export type IndoorCoachPlan = {
  overallIndoorRisk: IndoorRiskLevel
  safeVentilationWindow: SafeVentilationWindow
  recommendations: IndoorRecommendation[]
  checklist: IndoorChecklistItem[]
  dataLimitations: string[]
  confidenceScore: number
}

export type IndoorChecklistState = {
  date: string
  checkedIds: IndoorChecklistId[]
  hiddenIds: IndoorChecklistId[]
}
