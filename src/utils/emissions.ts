import type { SustainableOption } from '../types/sustainableAlternatives'
import type { FamilyProfile } from '../types/profile'
import { EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM } from '../services/impact/emissionFactors'

export type EmissionsMode =
  'car' | 'bus' | 'rail' | 'motorcycle' | SustainableOption | 'other'

export type EmissionsEstimate = {
  baselineKg: number
  alternativeKg: number
  savedKg: number
  impact: 'lower' | 'similar' | 'higher'
}

export const EMISSION_FACTORS_KG_PER_PASSENGER_KM = {
  car: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.car / 1000,
  bus: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.bus / 1000,
  rail: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.rail / 1000,
  motorcycle: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.motorcycle / 1000,
  'electric-vehicle':
    EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM['electric-vehicle'] / 1000,
  'public-transport':
    EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM['public-transport'] / 1000,
  carpool: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.carpool / 1000,
  walking: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.walking / 1000,
  cycling: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.cycling / 1000,
  remote: EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM.remote / 1000,
} as const

const factorForMode: Record<EmissionsMode, number | null> = {
  car: EMISSION_FACTORS_KG_PER_PASSENGER_KM.car,
  bus: EMISSION_FACTORS_KG_PER_PASSENGER_KM.bus,
  rail: EMISSION_FACTORS_KG_PER_PASSENGER_KM.rail,
  motorcycle: EMISSION_FACTORS_KG_PER_PASSENGER_KM.motorcycle,
  'public-transport': EMISSION_FACTORS_KG_PER_PASSENGER_KM['public-transport'],
  carpool: EMISSION_FACTORS_KG_PER_PASSENGER_KM.carpool,
  'electric-vehicle': EMISSION_FACTORS_KG_PER_PASSENGER_KM['electric-vehicle'],
  walking: EMISSION_FACTORS_KG_PER_PASSENGER_KM.walking,
  cycling: EMISSION_FACTORS_KG_PER_PASSENGER_KM.cycling,
  remote: EMISSION_FACTORS_KG_PER_PASSENGER_KM.remote,
  other: null,
}

export function normalizeCommuteMode(mode: string | undefined): EmissionsMode {
  switch (mode) {
    case 'car':
      return 'car'
    case 'walking':
    case 'cycling':
      return mode
    case 'two-wheeler':
      return 'motorcycle'
    case 'bus':
      return 'bus'
    case 'metro/train':
      return 'rail'
    case 'work from home':
      return 'remote'
    default:
      return 'other'
  }
}

export function estimateTripEmissions(
  roundTripDistanceKm: number | null,
  mode: EmissionsMode,
): number | null {
  const factor = factorForMode[mode]
  if (
    roundTripDistanceKm === null ||
    !Number.isFinite(roundTripDistanceKm) ||
    roundTripDistanceKm <= 0 ||
    factor === null
  ) {
    return null
  }
  return roundTripDistanceKm * factor
}

export function estimateEmissionsChange(
  roundTripDistanceKm: number | null,
  currentMode: EmissionsMode,
  alternativeMode: EmissionsMode,
): EmissionsEstimate | null {
  const baselineKg = estimateTripEmissions(roundTripDistanceKm, currentMode)
  const alternativeKg = estimateTripEmissions(
    roundTripDistanceKm,
    alternativeMode,
  )
  if (baselineKg === null || alternativeKg === null) return null
  const savedKg = Math.round((baselineKg - alternativeKg) * 100) / 100
  return {
    baselineKg: Math.round(baselineKg * 100) / 100,
    alternativeKg: Math.round(alternativeKg * 100) / 100,
    savedKg,
    impact: savedKg > 0.01 ? 'lower' : savedKg < -0.01 ? 'higher' : 'similar',
  }
}

export function preferredOptions(
  profile: FamilyProfile | null,
): SustainableOption[] {
  if (!profile) return []
  return profile.preferences.alternatives.flatMap((alternative) => {
    switch (alternative) {
      case 'public transport':
        return ['public-transport']
      case 'carpooling':
        return ['carpool']
      case 'EV':
        return ['electric-vehicle']
      case 'walking':
      case 'cycling':
        return [alternative]
      default:
        return []
    }
  })
}
