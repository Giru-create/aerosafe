/**
 * Rounded planning factors in g CO2e per passenger-kilometre.
 *
 * The rounded values carry forward AeroSafe's existing Sustainable Alternatives
 * assumptions, converted from kg to g. The UK Government publication below is
 * a methodology reference, not the source of these exact simplified values.
 * These factors are unsuitable for formal emissions reports.
 * https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025
 */
export const EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM = {
  car: 192,
  bus: 89,
  rail: 35,
  motorcycle: 102,
  'electric-vehicle': 52,
  'public-transport': 60,
  carpool: 96,
  walking: 0,
  cycling: 0,
  remote: 0,
} as const

export type ImpactTravelMode =
  keyof typeof EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM | 'unknown'
