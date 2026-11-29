import {
  chatReplySchema,
  chatRequestSchema,
  type ChatRequest,
  type ChatTurn,
} from '../server/ai/schemas/chatSchema'
import type { DailyPlan } from '../server/ai/schemas/dailyPlanSchema'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile } from '../types/profile'
import { toAiFamilyProfile } from './profilePayload'

export type ChatContext = ChatRequest['context']

/**
 * Builds a bounded context payload and shares profile details only with consent.
 */
export function buildChatContext(
  snapshot: AirQualitySnapshot | null,
  profile: FamilyProfile | null,
  plan: DailyPlan | null,
): ChatContext {
  return chatRequestSchema.shape.context.parse({
    location: snapshot
      ? {
          name: snapshot.locationName,
          country: snapshot.country,
          latitude: snapshot.latitude,
          longitude: snapshot.longitude,
          timezone: snapshot.timezone,
        }
      : null,
    currentAQI: snapshot?.currentAqi ?? null,
    pollutants: {
      pm2_5: snapshot?.pollutants.pm2_5.value ?? null,
      pm10: snapshot?.pollutants.pm10.value ?? null,
      nitrogenDioxide: snapshot?.pollutants.nitrogenDioxide.value ?? null,
      ozone: snapshot?.pollutants.ozone.value ?? null,
      carbonMonoxide: snapshot?.pollutants.carbonMonoxide.value ?? null,
      sulphurDioxide: snapshot?.pollutants.sulphurDioxide.value ?? null,
    },
    forecast: (snapshot?.forecast ?? []).slice(0, 24).map((point) => ({
      time: point.time,
      pm2_5: point.pm2_5,
      europeanAqi: point.europeanAqi,
      usAqi: point.usAqi,
    })),
    familyProfile:
      profile?.consentAcknowledged && profile.aiDataSharingAcknowledged
        ? toAiFamilyProfile(profile)
        : null,
    currentPlan: plan
      ? {
          riskLevel: plan.riskLevel,
          headline: plan.headline,
          recommendations: plan.dailySchedule
            .slice(0, 6)
            .map((item) => item.recommendedAction),
          dataLimitations: plan.dataLimitations.slice(0, 6),
          isFallback: plan.isFallback,
        }
      : null,
  })
}

/** Sends a validated chat request to the same-origin server route. */
export async function sendChatMessage(
  input: ChatRequest,
  fetchImpl: typeof fetch = fetch,
) {
  const request = chatRequestSchema.parse(input)
  const response = await fetchImpl('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok)
    throw new Error('The chat service could not process this request.')

  const parsedReply = chatReplySchema.safeParse(body)
  if (!parsedReply.success)
    throw new Error('The chat service returned an invalid reply.')
  return parsedReply.data
}

/** Returns the most recent completed turns, omitting failed unanswered messages. */
export function completedChatHistory(
  messages: Array<{ role: 'user' | 'assistant'; text: string }>,
): ChatTurn[] {
  const turns: ChatTurn[] = []
  let pendingUser: string | null = null

  for (const message of messages) {
    if (message.role === 'user') {
      pendingUser = message.text
    } else if (pendingUser !== null) {
      turns.push({ user: pendingUser, assistant: message.text })
      pendingUser = null
    }
  }

  return turns.slice(-6)
}
