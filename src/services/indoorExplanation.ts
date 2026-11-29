import {
  IndoorExplanationResponseSchema,
  type IndoorExplanationResponse,
} from '../server/ai/schemas/indoorExplanationSchema'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { IndoorRecommendation } from '../types/indoorCoach'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import { toAiFamilyProfile } from './profilePayload'

type IndoorExplanationRequest = {
  snapshot: AirQualitySnapshot
  profile: FamilyProfile
  risk: RiskAssessment
  recommendations: IndoorRecommendation[]
}

export async function explainIndoorRecommendations(
  context: IndoorExplanationRequest,
): Promise<IndoorExplanationResponse> {
  const response = await fetch('/api/indoor-coach/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      airQuality: context.snapshot,
      forecast: context.snapshot.forecast,
      familyProfile: toAiFamilyProfile(context.profile),
      riskOutput: {
        level: context.risk.level,
        score: context.risk.score,
        factors: context.risk.factors,
        precautions: context.risk.precautions,
      },
      recommendations: context.recommendations.map(
        ({ id, title, action, whyItHelps }) => ({
          id,
          title,
          action,
          whyItHelps,
        }),
      ),
    }),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(
      body?.error ?? 'Indoor recommendations could not be explained.',
    )
  }
  const parsed = IndoorExplanationResponseSchema.safeParse(
    await response.json(),
  )
  if (!parsed.success)
    throw new Error('The explanation service returned invalid data.')
  return parsed.data
}
