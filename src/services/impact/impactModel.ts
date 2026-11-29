import { z } from 'zod'
import {
  EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM,
  type ImpactTravelMode,
} from './emissionFactors'

export const ImpactConfidenceSchema = z.enum([
  'live',
  'forecast',
  'profile',
  'general',
])
export type ImpactConfidence = z.infer<typeof ImpactConfidenceSchema>

const EstimateBaseSchema = z.object({
  confidence: ImpactConfidenceSchema,
  limitation: z.string().min(1).max(500),
})

export const ExposureReductionResultSchema = EstimateBaseSchema.extend({
  value: z.number().finite().nullable(),
})

export const MaskBenefitResultSchema = EstimateBaseSchema.extend({
  range: z.object({
    minimumPercent: z.number().finite().nonnegative(),
    maximumPercent: z.number().finite().nonnegative(),
  }),
  note: z.string().min(1).max(300),
})

export const IndoorBenefitResultSchema = EstimateBaseSchema.extend({
  value: z.enum(['Low', 'Medium', 'High']),
  note: z.string().min(1).max(300),
})

export const CO2SavingsResultSchema = EstimateBaseSchema.extend({
  value: z.number().finite().nullable(),
})

export const ActivityIntensitySchema = z.enum(['rest', 'walking', 'jogging'])

export const ExposureScheduleItemSchema = z.object({
  time: z.string().trim().min(1).max(80),
  outdoorMinutes: z.number().finite().min(0).max(1440),
  intensity: ActivityIntensitySchema,
})

export const HourlyPM2_5Schema = z.object({
  time: z.string().trim().min(1).max(80),
  value: z.number().finite().min(0).max(1_000_000),
  source: z.enum(['live', 'forecast']),
})

export const ExposureReductionInputSchema = z.object({
  baselineSchedule: z.array(ExposureScheduleItemSchema).max(48),
  plannedSchedule: z.array(ExposureScheduleItemSchema).max(48),
  hourlyPM2_5: z.array(HourlyPM2_5Schema).max(72),
})

export const MaskBenefitInputSchema = z.object({
  maskType: z.enum(['none', 'surgical', 'N95']),
})

export const IndoorBenefitInputSchema = z.object({
  purifier: z.boolean(),
  windowsClosed: z.boolean(),
  exhaustOn: z.boolean(),
})

const TravelModeSchema = z.enum([
  'car',
  'bus',
  'rail',
  'motorcycle',
  'electric-vehicle',
  'public-transport',
  'carpool',
  'walking',
  'cycling',
  'remote',
  'unknown',
])

export const CO2SavingsInputSchema = z.object({
  distanceKm: z.number().finite().min(0).max(1_000_000).nullable(),
  fromMode: TravelModeSchema,
  toMode: TravelModeSchema,
})

export type ExposureScheduleItem = z.infer<typeof ExposureScheduleItemSchema>
export type HourlyPM2_5 = z.infer<typeof HourlyPM2_5Schema>
export type ExposureReductionInput = z.infer<
  typeof ExposureReductionInputSchema
>
export type MaskType = z.infer<typeof MaskBenefitInputSchema>['maskType']
export type IndoorBenefitInput = z.infer<typeof IndoorBenefitInputSchema>
export type CO2SavingsInput = z.infer<typeof CO2SavingsInputSchema>
export type ExposureReductionEstimate = z.infer<
  typeof ExposureReductionResultSchema
>
export type MaskBenefitEstimate = z.infer<typeof MaskBenefitResultSchema>
export type IndoorBenefitEstimate = z.infer<typeof IndoorBenefitResultSchema>
export type CO2SavingsEstimate = z.infer<typeof CO2SavingsResultSchema>

const INTENSITY_FACTORS: Record<ExposureScheduleItem['intensity'], number> = {
  rest: 1,
  walking: 1.5,
  jogging: 2.5,
}

/**
 * Estimates a relative outdoor PM2.5 dose change using supplied schedules.
 *
 * The proxy is outdoor minutes × hourly PM2.5 × activity intensity. It is not
 * an estimate of personal inhaled dose or a health outcome.
 */
export function estimateExposureReduction(
  input: ExposureReductionInput,
): ExposureReductionEstimate {
  const parsed = ExposureReductionInputSchema.parse(input)
  const readings = new Map(
    parsed.hourlyPM2_5.map((reading) => [reading.time, reading]),
  )
  const usedSources: Array<HourlyPM2_5['source']> = []

  function dose(schedule: ExposureScheduleItem[]): number | null {
    let total = 0
    for (const activity of schedule) {
      const reading = readings.get(activity.time)
      if (!reading) return null
      usedSources.push(reading.source)
      total +=
        activity.outdoorMinutes *
        reading.value *
        INTENSITY_FACTORS[activity.intensity]
    }
    return total
  }

  const baselineDose = dose(parsed.baselineSchedule)
  const plannedDose = dose(parsed.plannedSchedule)
  if (
    parsed.baselineSchedule.length === 0 ||
    parsed.plannedSchedule.length === 0 ||
    baselineDose === null ||
    plannedDose === null ||
    baselineDose <= 0
  ) {
    return {
      value: null,
      confidence: 'general',
      limitation:
        'A matching PM2.5 reading and non-zero baseline activity duration are required; this simplified dose proxy does not estimate personal inhaled dose or health outcomes.',
    }
  }

  const confidence: ImpactConfidence = usedSources.includes('forecast')
    ? 'forecast'
    : 'live'
  return {
    value:
      Math.round(((baselineDose - plannedDose) / baselineDose) * 10000) / 100,
    confidence,
    limitation:
      'Modelled from supplied outdoor minutes, PM2.5 readings, and simple activity factors; it does not estimate personal inhaled dose or health outcomes, and route, breathing rate, indoor exposure, and individual conditions are not modelled.',
  }
}

/**
 * Returns an illustrative mask filtration range, not a personal protection
 * or inhaled-dose reduction estimate.
 */
export function estimateMaskBenefit(input: {
  maskType: MaskType
}): MaskBenefitEstimate {
  const { maskType } = MaskBenefitInputSchema.parse(input)
  // NIOSH N95 certification requires at least 95% filter efficiency in test
  // conditions; this is not a real-world wearer-protection estimate.
  // Source: https://www.cdc.gov/niosh/npptl/topics/respirators/disp_part/default.html
  // Surgical-mask upper bound is an illustrative app range, not a standardized rating.
  const ranges: Record<MaskType, MaskBenefitEstimate['range']> = {
    none: { minimumPercent: 0, maximumPercent: 0 },
    surgical: { minimumPercent: 0, maximumPercent: 30 },
    N95: { minimumPercent: 0, maximumPercent: 95 },
  }

  return {
    range: ranges[maskType],
    confidence: 'general',
    note: 'Illustrative filter range only; it is not a personal dose-reduction estimate.',
    limitation:
      'Actual wearer protection varies and depends on fit and consistent use; a certified filter rating is not a guarantee of real-world protection.',
  }
}

/**
 * Qualitatively scores a combination of indoor particle-control measures.
 * It deliberately does not estimate a PM2.5 percentage.
 */
export function estimateIndoorBenefit(
  input: IndoorBenefitInput,
): IndoorBenefitEstimate {
  const { purifier, windowsClosed, exhaustOn } =
    IndoorBenefitInputSchema.parse(input)
  const controls = Number(purifier) + Number(windowsClosed) + Number(exhaustOn)
  const value =
    purifier && windowsClosed && exhaustOn
      ? 'High'
      : controls >= 2
        ? 'Medium'
        : 'Low'

  return {
    value,
    confidence: 'profile',
    note: 'A qualitative planning label for the selected measures, not a measured indoor-air result.',
    limitation:
      'Results depend on purifier sizing and filter condition, how well the room is sealed, and whether the exhaust vents outdoors and captures the source.',
  }
}

/**
 * Estimates approximate trip emissions avoided in kg CO2e.
 * A negative value means the selected alternative has higher estimated emissions.
 */
export function estimateCO2Savings(input: CO2SavingsInput): CO2SavingsEstimate {
  const { distanceKm, fromMode, toMode } = CO2SavingsInputSchema.parse(input)
  const fromFactor = factorForMode(fromMode)
  const toFactor = factorForMode(toMode)

  if (distanceKm === null || fromFactor === null || toFactor === null) {
    return {
      value: null,
      confidence: 'general',
      limitation:
        'A trip distance and known travel-mode factors are required; factors are approximate passenger-kilometre averages.',
    }
  }

  return {
    value:
      Math.round(((distanceKm * (fromFactor - toFactor)) / 1000) * 1000) / 1000,
    confidence: 'general',
    limitation:
      'Approximate planning estimate using simplified passenger-kilometre factors; actual emissions depend on vehicle, fuel, occupancy, electricity mix, and route.',
  }
}

function factorForMode(mode: ImpactTravelMode): number | null {
  if (mode === 'unknown') return null
  return EMISSION_FACTORS_G_CO2E_PER_PASSENGER_KM[mode]
}
