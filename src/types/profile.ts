import { z } from 'zod'

export const ageGroups = [
  'Child under 5',
  'Child 5–12',
  'Teen 13–17',
  'Adult 18–59',
  'Older adult 60+',
] as const
export const healthConditions = [
  'none',
  'asthma',
  'COPD',
  'other lung condition',
  'heart disease',
  'pregnancy',
  'allergies',
] as const
export const commuteModes = [
  'walking',
  'cycling',
  'two-wheeler',
  'car',
  'bus',
  'metro/train',
  'work from home',
  'other',
] as const
export const exerciseOptions = [
  'none',
  'walking',
  'running',
  'cycling',
  'outdoor sports',
] as const
export const purifierLocations = [
  'bedroom',
  'living room',
  'multiple rooms',
  'none',
] as const
export const cookingFuels = [
  'LPG',
  'induction/electric',
  'biomass',
  'wood',
  'coal',
  'other',
] as const
export const languages = ['English', 'Hindi'] as const
export const alternatives = [
  'walking',
  'cycling',
  'public transport',
  'carpooling',
  'EV',
  'none',
] as const

export const householdMemberSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(40),
  ageGroup: z.enum(ageGroups),
  healthConditions: z
    .array(z.enum(healthConditions))
    .max(healthConditions.length),
  spendsOutdoors: z.boolean(),
  outdoorMinutes: z.number().int().min(0).max(960),
})

export const familyProfileSchema = z.object({
  version: z.literal(1),
  consentAcknowledged: z.boolean(),
  aiDataSharingAcknowledged: z.boolean().default(false),
  members: z.array(householdMemberSchema).min(1).max(10),
  routine: z.object({
    commuteMode: z.enum(commuteModes),
    commuteTime: z.string().trim().min(1).max(60),
    exercise: z.enum(exerciseOptions),
    usualActivityTime: z.string().trim().min(1).max(60),
    schoolOrOfficeTiming: z.string().trim().max(60),
  }),
  home: z.object({
    purifierAvailable: z.enum(['yes', 'no', 'unsure']),
    purifierLocation: z.enum(purifierLocations),
    cookingFuel: z.enum(cookingFuels),
    kitchenExhaust: z.enum(['yes', 'no']),
    ventilation: z.enum([
      'open windows',
      'limited ventilation',
      'air-conditioned',
      'unsure',
    ]),
    smokeExposure: z.enum(['yes', 'no', 'sometimes']),
    budget: z.enum(['free only', 'low cost', 'flexible']),
  }),
  preferences: z.object({
    language: z.enum(languages),
    alternatives: z.array(z.enum(alternatives)).max(alternatives.length),
  }),
  updatedAt: z.string().datetime(),
})

export const aiFamilyProfileSchema = z.object({
  consentAcknowledged: z.literal(true),
  aiDataSharingAcknowledged: z.literal(true),
  members: z
    .array(householdMemberSchema.omit({ id: true, name: true }))
    .min(1)
    .max(10),
  routine: familyProfileSchema.shape.routine,
  home: familyProfileSchema.shape.home,
  preferences: familyProfileSchema.shape.preferences,
})

export type HouseholdMember = z.infer<typeof householdMemberSchema>
export type FamilyProfile = z.infer<typeof familyProfileSchema>
export type AiFamilyProfile = z.infer<typeof aiFamilyProfileSchema>

export type RiskLevel = 'low' | 'moderate' | 'high' | 'very high'

export type RiskAssessment = {
  level: RiskLevel
  score: number
  factors: string[]
  precautions: string[]
  highestRiskMember: HouseholdMember | null
  explanation: string
}
