import type { Request, Response } from 'express'
import { z } from 'zod'
import { aiFamilyProfileSchema } from '../../types/profile'
import { createRateLimiter } from '../rateLimit'
import { airQualitySnapshotSchema, forecastPointSchema } from './dailyPlan'
import { generateIndoorExplanations } from '../ai/indoorExplanationClient'
import { IndoorExplanationSchema } from '../ai/schemas/indoorExplanationSchema'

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
    id: z.string().min(1).max(80),
    title: z.string().min(1).max(160),
    action: z.string().min(1).max(500),
    whyItHelps: z.string().min(1).max(500),
  })
  .strict()

export const indoorExplanationRequestSchema = z
  .object({
    airQuality: airQualitySnapshotSchema,
    forecast: z.array(forecastPointSchema).max(48),
    familyProfile: aiFamilyProfileSchema,
    riskOutput: riskOutputSchema,
    recommendations: z.array(recommendationSchema).min(1).max(20),
  })
  .strict()

type ExplanationGenerator = typeof generateIndoorExplanations

export function createIndoorCoachHandler(
  generate: ExplanationGenerator = generateIndoorExplanations,
) {
  return async function indoorCoachHandler(
    request: Request,
    response: Response,
  ) {
    const parsed = indoorExplanationRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({
        error:
          'Invalid indoor explanation context. Check the supplied air-quality and recommendation data.',
      })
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
          'AI explanations are unavailable; rule-based guidance remains available.',
      })
      return
    }
    if (!result.explanations) {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          result.error ??
          'AI explanations are unavailable; rule-based guidance remains available.',
      })
      return
    }

    const validated = IndoorExplanationSchema.safeParse({
      explanations: result.explanations,
    })
    if (!validated.success) {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          'AI explanations were invalid; rule-based guidance remains available.',
      })
      return
    }

    const explanationsById = new Map(
      validated.data.explanations.map(({ id, explanation }) => [
        id,
        explanation,
      ]),
    )
    if (ids.some((id) => !explanationsById.has(id))) {
      response.json({
        explanations: [],
        isFallback: true,
        message:
          'AI explanations did not match the recommendations; rule-based guidance remains available.',
      })
      return
    }

    response.json({
      explanations: ids.map((id) => ({
        id,
        explanation: explanationsById.get(id)!,
      })),
      isFallback: false,
    })
  }
}

const indoorExplanationRates = new Map<
  string,
  { count: number; resetAt: number }
>()

export const indoorCoachHandler = createIndoorCoachHandler()
export const indoorCoachRateLimit = createRateLimiter(
  8,
  10 * 60 * 1000,
  indoorExplanationRates,
)
