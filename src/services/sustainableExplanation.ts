import {
  SustainableExplanationResponseSchema,
  type SustainableExplanationResponse,
} from '../server/ai/schemas/sustainableExplanationSchema'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import type { SustainableRecommendation } from '../types/sustainableAlternatives'
import { toAiFamilyProfile } from './profilePayload'

type ExplanationContext = {
  snapshot: AirQualitySnapshot
  profile: FamilyProfile
  risk: RiskAssessment
  recommendations: SustainableRecommendation[]
}

export async function explainSustainableRecommendations(
  context: ExplanationContext,
): Promise<SustainableExplanationResponse> {
  const response = await fetch('/api/sustainable-alternatives/explain', {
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
        ({
          id,
          title,
          action,
          whyItHelps,
          bestTimeWindow,
          tradeoffs,
          exposureImpact,
          emissionImpact,
          estimatedCO2SavedKg,
        }) => ({
          id,
          title,
          action,
          whyItHelps,
          bestTimeWindow,
          tradeoffs,
          exposureImpact,
          emissionImpact,
          ...(estimatedCO2SavedKg === undefined ? {} : { estimatedCO2SavedKg }),
        }),
      ),
    }),
  })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string
    } | null
    throw new Error(
      body?.error ?? 'Sustainable recommendations could not be explained.',
    )
  }
  const parsed = SustainableExplanationResponseSchema.safeParse(
    await response.json(),
  )
  if (!parsed.success)
    throw new Error('The explanation service returned invalid data.')
  return parsed.data
}
