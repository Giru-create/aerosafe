import {
  GEMINI_SUSTAINABLE_EXPLANATION_SCHEMA,
  SustainableExplanationSchema,
  type SustainableExplanation,
} from './schemas/sustainableExplanationSchema'
import { buildSustainableExplanationPrompt } from './prompts/sustainableExplanationPrompt'

export type SustainableExplanationResult = {
  explanations: SustainableExplanation[] | null
  error?: string
}

export async function generateSustainableExplanations(
  context: unknown,
  expectedIds: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<SustainableExplanationResult> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey)
    return {
      explanations: null,
      error: 'Gemini is not configured on the server.',
    }

  try {
    const response = await fetchImpl(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: buildSustainableExplanationPrompt(context) }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_SUSTAINABLE_EXPLANATION_SCHEMA,
          },
        }),
      },
    )
    if (!response.ok) {
      if (response.status === 429)
        return {
          explanations: null,
          error: 'Gemini is temporarily rate-limited.',
        }
      if (response.status === 401 || response.status === 403)
        return {
          explanations: null,
          error: 'Gemini credentials are invalid or expired.',
        }
      return { explanations: null, error: 'Gemini is currently unavailable.' }
    }

    const json: {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    } | null = await response.json().catch(() => null)
    const text = json?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
    if (!text)
      return {
        explanations: null,
        error: 'Gemini returned an empty explanation.',
      }

    let responseJson: unknown
    try {
      responseJson = JSON.parse(text)
    } catch {
      return {
        explanations: null,
        error: 'Gemini returned invalid explanation JSON.',
      }
    }
    const parsed = SustainableExplanationSchema.safeParse(responseJson)
    if (!parsed.success)
      return {
        explanations: null,
        error: 'Gemini returned invalid explanation data.',
      }
    const actualIds = parsed.data.explanations.map(({ id }) => id)
    if (
      actualIds.length !== expectedIds.length ||
      new Set(actualIds).size !== actualIds.length ||
      expectedIds.some((id) => !actualIds.includes(id))
    ) {
      return {
        explanations: null,
        error: 'Gemini did not explain exactly the supplied recommendations.',
      }
    }
    return { explanations: parsed.data.explanations }
  } catch {
    return { explanations: null, error: 'Gemini could not be reached.' }
  }
}
