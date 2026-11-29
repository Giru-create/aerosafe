import { z } from 'zod'
import {
  CO2SavingsResultSchema,
  ExposureReductionResultSchema,
} from '../../../services/impact/impactModel'

export const DailyPlanItemImpactSchema = z.object({
  exposureReduction: ExposureReductionResultSchema.optional(),
  co2Savings: CO2SavingsResultSchema.optional(),
})

export const DailyScheduleItemSchema = z.object({
  time: z.string().min(1).max(60),
  activity: z.string().min(1).max(120),
  recommendedAction: z.string().min(1).max(500),
  reason: z.string().min(1).max(500),
  estimatedImpact: z.string().min(1).max(300),
  confidence: z.enum(['low', 'medium', 'high']),
  category: z.enum([
    'commute',
    'school',
    'work',
    'exercise',
    'errands',
    'indoor',
    'sleep',
    'cooking',
    'other',
  ]),
  impact: DailyPlanItemImpactSchema.optional(),
})

export const DailyPlanSchema = z.object({
  riskLevel: z.enum(['low', 'moderate', 'high', 'very high']),
  headline: z.string().min(1).max(200),
  planGeneratedAt: z.string().datetime(),
  dataSource: z
    .array(z.enum(['live', 'forecast', 'user-profile', 'general-guidance']))
    .min(1),
  dailySchedule: z.array(DailyScheduleItemSchema).min(1).max(24),
  indoorActions: z
    .array(
      z.object({
        action: z.string().min(1).max(300),
        whenToDoIt: z.string().min(1).max(100),
        whyItHelps: z.string().min(1).max(400),
        effectiveness: z.enum(['low', 'medium', 'high']),
        costTier: z.enum(['free', 'low', 'medium']),
        evidenceNote: z.string().min(1).max(300),
      }),
    )
    .max(12),
  sustainableAlternatives: z
    .array(
      z.object({
        alternative: z.string().min(1).max(200),
        feasibility: z.enum(['easy', 'moderate', 'difficult']),
        estimatedBenefit: z.string().min(1).max(300),
        tradeoffs: z.string().min(1).max(300),
        bestTimeWindow: z.string().min(1).max(100),
      }),
    )
    .max(12),
  healthWarnings: z.array(z.string().min(1).max(300)).max(12),
  dataLimitations: z.array(z.string().min(1).max(300)).max(12),
  confidenceScore: z.number().int().min(0).max(100),
  isFallback: z.boolean(),
})

export type DailyPlan = z.infer<typeof DailyPlanSchema>

export const GeminiDailyPlanSchema = DailyPlanSchema.extend({
  dailySchedule: z
    .array(DailyScheduleItemSchema.omit({ impact: true }))
    .min(1)
    .max(24),
})

export const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    riskLevel: {
      type: 'STRING',
      enum: ['low', 'moderate', 'high', 'very high'],
    },
    headline: { type: 'STRING' },
    planGeneratedAt: { type: 'STRING' },
    dataSource: {
      type: 'ARRAY',
      items: {
        type: 'STRING',
        enum: ['live', 'forecast', 'user-profile', 'general-guidance'],
      },
    },
    dailySchedule: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          time: { type: 'STRING' },
          activity: { type: 'STRING' },
          recommendedAction: { type: 'STRING' },
          reason: { type: 'STRING' },
          estimatedImpact: { type: 'STRING' },
          confidence: { type: 'STRING', enum: ['low', 'medium', 'high'] },
          category: {
            type: 'STRING',
            enum: [
              'commute',
              'school',
              'work',
              'exercise',
              'errands',
              'indoor',
              'sleep',
              'cooking',
              'other',
            ],
          },
        },
        required: [
          'time',
          'activity',
          'recommendedAction',
          'reason',
          'estimatedImpact',
          'confidence',
          'category',
        ],
      },
    },
    indoorActions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          action: { type: 'STRING' },
          whenToDoIt: { type: 'STRING' },
          whyItHelps: { type: 'STRING' },
          effectiveness: { type: 'STRING', enum: ['low', 'medium', 'high'] },
          costTier: { type: 'STRING', enum: ['free', 'low', 'medium'] },
          evidenceNote: { type: 'STRING' },
        },
        required: [
          'action',
          'whenToDoIt',
          'whyItHelps',
          'effectiveness',
          'costTier',
          'evidenceNote',
        ],
      },
    },
    sustainableAlternatives: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          alternative: { type: 'STRING' },
          feasibility: {
            type: 'STRING',
            enum: ['easy', 'moderate', 'difficult'],
          },
          estimatedBenefit: { type: 'STRING' },
          tradeoffs: { type: 'STRING' },
          bestTimeWindow: { type: 'STRING' },
        },
        required: [
          'alternative',
          'feasibility',
          'estimatedBenefit',
          'tradeoffs',
          'bestTimeWindow',
        ],
      },
    },
    healthWarnings: { type: 'ARRAY', items: { type: 'STRING' } },
    dataLimitations: { type: 'ARRAY', items: { type: 'STRING' } },
    confidenceScore: { type: 'INTEGER' },
    isFallback: { type: 'BOOLEAN' },
  },
  required: [
    'riskLevel',
    'headline',
    'planGeneratedAt',
    'dataSource',
    'dailySchedule',
    'indoorActions',
    'sustainableAlternatives',
    'healthWarnings',
    'dataLimitations',
    'confidenceScore',
    'isFallback',
  ],
} as const
