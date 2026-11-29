import type { Request, Response } from 'express'
import { z } from 'zod'
import { aiFamilyProfileSchema } from '../../types/profile'
import { createRateLimiter } from '../rateLimit'
import { airQualitySnapshotSchema, forecastPointSchema } from './dailyPlan'
import { generateSustainableExplanations } from '../ai/sustainableExplanationClient'
import { SustainableExplanationSchema } from '../ai/schemas/sustainableExplanationSchema'

const riskOutputSchema = z
  .object({
    level: z.enum(['low', 'moderate', 'high', 'very high']),
    score: z.number().int().min(0).max(100),
    factors: z.array(z.string().max(300)).max(20),
    precautions: z.array(z.string().max(300)).max(20),
  })
  .strict()

const recommendationSchema = z
  .object({
    id: z.string().min(1).max(100),
    title: z.string().min(1).max(160),
    action: z.string().min(1).max(600),
    whyItHelps: z.string().min(1).max(700),
    bestTimeWindow: z.string().max(200),
    tradeoffs: z.string().max(500),
    exposureImpact: z.enum(['lower', 'similar', 'higher', 'unknown', 'unsafe']),
    emissionImpact: z.enum(['lower', 'similar', 'higher', 'unknown']),
    estimatedCO2SavedKg: z.number().finite().nonnegative().optional(),
  })
  .strict()

export const sustainableExplanationRequestSchema = z
  .object({
    airQuality: airQualitySnapshotSchema,
    forecast: z.array(forecastPointSchema).max(48),
    familyProfile: aiFamilyProfileSchema,
    riskOutput: riskOutputSchema,
    recommendations: z.array(recommendationSchema).min(1).max(20),
  })
  .strict()

type ExplanationGenerator = typeof generateSustainableExplanations

export function createSustainableExplanationHandler(
  generate: ExplanationGenerator = generateSustainableExplanations,
) {
  return async function sustainableExplanationHandler(
    request: Request,
    response: Response,
  ) {
    const parsed = sustainableExplanationRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      response
        .status(400)
        .json({ error: 'Invalid sustainable-plan explanation context.' })
      return
    }
    const ids = parsed.data.recommendations.map(({ id }) => id)
    if (new Set(ids).size !== ids.length) {
      response
        .status(400)
        .json({ error: 'Recommendation identifiers must be unique.' })
      return
    }

    let result: Awaited<ReturnType<ExplanationGenerator>>
    try {
      result = await generate(parsed.data, ids)
    } catch {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          'AI explanations are unavailable; rule-based recommendations remain available.',
      })
      return
    }
    if (!result.explanations) {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          result.error ??
          'AI explanations are unavailable; rule-based recommendations remain available.',
      })
      return
    }

    const validated = SustainableExplanationSchema.safeParse({
      explanations: result.explanations,
    })
    if (!validated.success) {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          'AI explanations were invalid; rule-based recommendations remain available.',
      })
      return
    }
    const byId = new Map(
      validated.data.explanations.map(({ id, explanation }) => [
        id,
        explanation,
      ]),
    )
    if (ids.some((id) => !byId.has(id))) {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          'AI explanations did not match the selected recommendations; rule-based guidance remains available.',
      })
      return
    }
    response.json({
      explanations: ids.map((id) => ({ id, explanation: byId.get(id)! })),
      isFallback: false,
    })
  }
}

const sustainableExplanationRates = new Map<
  string,
  { count: number; resetAt: number }
>()

export const sustainableExplanationHandler =
  createSustainableExplanationHandler()
export const sustainableAlternativesRateLimit = createRateLimiter(
  8,
  10 * 60 * 1000,
  sustainableExplanationRates,
)
