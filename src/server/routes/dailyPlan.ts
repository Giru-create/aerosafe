import type { Request, Response } from 'express'
import { z } from 'zod'
import { assessFamilyRisk } from '../../utils/riskEngine'
import { createFallbackPlan } from '../../utils/fallbackPlanner'
import { generateDailyPlan } from '../ai/geminiClient'
import { DailyPlanSchema } from '../ai/schemas/dailyPlanSchema'
import { aiFamilyProfileSchema, type FamilyProfile } from '../../types/profile'
import { recomputePlanImpacts } from '../../services/impact/planImpact'
import { createRateLimiter } from '../rateLimit'

const nullableNumber = z.number().finite().nullable()
const nullableNonnegative = z.number().finite().nonnegative().nullable()
export const forecastPointSchema = z.object({
  time: z.string().max(80),
  pm2_5: nullableNonnegative,
  pm10: nullableNonnegative,
  nitrogenDioxide: nullableNonnegative,
  ozone: nullableNonnegative,
  carbonMonoxide: nullableNonnegative,
  sulphurDioxide: nullableNonnegative,
  europeanAqi: nullableNonnegative,
  usAqi: nullableNonnegative,
  temperature: nullableNumber,
  relativeHumidity: z.number().finite().min(0).max(100).nullable(),
  windSpeed: nullableNonnegative,
  weatherCode: nullableNumber,
})
const outdoorWindowSchema = z
  .object({
    start: z.string().datetime(),
    end: z.string().datetime(),
    label: z.string().max(120),
    pm2_5: nullableNumber,
    aqi: nullableNumber,
    category: z.enum([
      'Good',
      'Moderate',
      'Unhealthy for Sensitive Groups',
      'Unhealthy',
      'Very Unhealthy',
      'Hazardous',
    ]),
  })
  .nullable()
export const airQualitySnapshotSchema = z.object({
  locationName: z.string().min(1).max(120),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  country: z.string().max(120),
  timezone: z.string().max(80),
  retrievedAt: z.string().datetime(),
  pollutants: z.object({
    pm2_5: z.object({ value: nullableNonnegative, unit: z.string().max(30) }),
    pm10: z.object({ value: nullableNonnegative, unit: z.string().max(30) }),
    nitrogenDioxide: z.object({
      value: nullableNonnegative,
      unit: z.string().max(30),
    }),
    ozone: z.object({ value: nullableNonnegative, unit: z.string().max(30) }),
    carbonMonoxide: z.object({
      value: nullableNonnegative,
      unit: z.string().max(30),
    }),
    sulphurDioxide: z.object({
      value: nullableNonnegative,
      unit: z.string().max(30),
    }),
  }),
  currentAqi: nullableNonnegative,
  category: z.enum([
    'Good',
    'Moderate',
    'Unhealthy for Sensitive Groups',
    'Unhealthy',
    'Very Unhealthy',
    'Hazardous',
  ]),
  forecast: z.array(forecastPointSchema).max(48),
  trend: z.enum(['improving', 'worsening', 'stable']),
  bestOutdoorWindow: outdoorWindowSchema,
  worstOutdoorWindow: outdoorWindowSchema,
  dataSource: z.literal('Open-Meteo'),
  isDemoData: z.boolean(),
  weather: z
    .object({
      temperature: nullableNumber,
      relativeHumidity: z.number().finite().min(0).max(100).nullable(),
      windSpeed: nullableNonnegative,
      weatherCode: nullableNumber,
    })
    .optional(),
})

export const planContextSchema = z.object({
  language: z.enum(['English', 'Hindi']).default('English'),
  location: z.object({
    name: z.string().min(1).max(120),
    country: z.string().max(120),
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string().max(80),
  }),
  currentDateTime: z.string().datetime(),
  airQuality: airQualitySnapshotSchema,
  forecast: z.array(forecastPointSchema).max(48),
  familyProfile: aiFamilyProfileSchema,
})

const planRates = new Map<string, { count: number; resetAt: number }>()

export function dailyPlanHandler(request: Request, response: Response) {
  const parsed = planContextSchema.safeParse(request.body)
  if (!parsed.success) {
    response.status(400).json({
      error:
        'Invalid plan context. Required air-quality and profile data is missing or malformed.',
    })
    return
  }

  const airQuality = parsed.data.airQuality
  const familyProfile: FamilyProfile = {
    version: 1,
    consentAcknowledged: true,
    aiDataSharingAcknowledged: true,
    members: parsed.data.familyProfile.members.map((member, index) => ({
      ...member,
      id: `member-${index + 1}`,
      name: `Household member ${index + 1}`,
    })),
    routine: parsed.data.familyProfile.routine,
    home: parsed.data.familyProfile.home,
    preferences: parsed.data.familyProfile.preferences,
    updatedAt: new Date().toISOString(),
  }

  const risk = assessFamilyRisk(airQuality, familyProfile)
  const aiContext = {
    language: parsed.data.language,
    location: {
      name: airQuality.locationName,
      country: airQuality.country,
      latitude: airQuality.latitude,
      longitude: airQuality.longitude,
      timezone: airQuality.timezone,
    },
    currentDateTime: new Date().toISOString(),
    airQuality,
    forecast: airQuality.forecast,
    familyProfile: parsed.data.familyProfile,
    riskAssessment: {
      level: risk.level,
      score: risk.score,
      factors: risk.factors,
      precautions: risk.precautions,
      explanation: risk.explanation,
      highestRiskMember: risk.highestRiskMember
        ? {
            ageGroup: risk.highestRiskMember.ageGroup,
            healthConditions: risk.highestRiskMember.healthConditions,
          }
        : null,
    },
    sources: {
      currentAirQuality: airQuality.isDemoData
        ? 'demo data, not live'
        : 'Open-Meteo current data',
      forecast: 'Open-Meteo forecast estimates',
      profile: 'user-provided household profile',
    },
  }
  generateDailyPlan(aiContext)
    .then((result) => {
      if (result.plan) {
        const validated = DailyPlanSchema.safeParse(result.plan)
        if (validated.success) {
          const highExposureThreshold =
            !airQuality.isDemoData &&
            ((airQuality.currentAqi !== null && airQuality.currentAqi >= 151) ||
              airQuality.category === 'Very Unhealthy' ||
              airQuality.category === 'Hazardous' ||
              (airQuality.pollutants.pm2_5.value !== null &&
                airQuality.pollutants.pm2_5.value >= 75))
          const safePlan = {
            ...validated.data,
            riskLevel: risk.level,
            planGeneratedAt: new Date().toISOString(),
            dataSource: [
              ...(!airQuality.isDemoData ? ['live' as const] : []),
              'forecast' as const,
              'user-profile' as const,
              'general-guidance' as const,
            ],
            dailySchedule: validated.data.dailySchedule.map((item) =>
              highExposureThreshold && item.category === 'exercise'
                ? {
                    ...item,
                    recommendedAction:
                      "Given this plan's precautionary high-exposure threshold, avoid strenuous outdoor exercise for now. Consider an indoor alternative or postponing, and follow local official advisories.",
                    reason: `Supplied current category: ${airQuality.category}${airQuality.currentAqi === null ? '' : `; AQI ${airQuality.currentAqi}`}${airQuality.pollutants.pm2_5.value === null ? '' : `; PM2.5 ${airQuality.pollutants.pm2_5.value} ${airQuality.pollutants.pm2_5.unit}`}. This is a conservative planning threshold, not a medical assessment.`,
                    estimatedImpact:
                      'May reduce outdoor exposure during exercise; no health outcome is guaranteed.',
                    confidence: 'high' as const,
                  }
                : item,
            ),
            healthWarnings: [
              ...validated.data.healthWarnings,
              'AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
            ],
            dataLimitations: [
              ...validated.data.dataLimitations,
              ...(airQuality.isDemoData
                ? ['Air-quality values are demo data, not live measurements.']
                : []),
            ],
            isFallback: false,
          }
          response.json(
            DailyPlanSchema.parse(
              recomputePlanImpacts(safePlan, airQuality, familyProfile),
            ),
          )
          return
        }
      }
      response.json(
        createFallbackPlan(airQuality, familyProfile, risk, new Date()),
      )
    })
    .catch(() => {
      response.json(
        createFallbackPlan(airQuality, familyProfile, risk, new Date()),
      )
    })
}

export const planRateLimit = createRateLimiter(12, 10 * 60 * 1000, planRates)
