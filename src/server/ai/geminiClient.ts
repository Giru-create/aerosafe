import {
  GeminiDailyPlanSchema,
  GEMINI_RESPONSE_SCHEMA,
  type DailyPlan,
} from './schemas/dailyPlanSchema'
import { buildDailyPlanPrompt } from './prompts/dailyPlanPrompt'

export type GeminiResult = { plan: DailyPlan | null; error?: string }

export async function generateDailyPlan(
  context: unknown,
  fetchImpl: typeof fetch = fetch,
): Promise<GeminiResult> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey)
    return { plan: null, error: 'Gemini is not configured on the server.' }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetchImpl(endpoint, {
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
              parts: [{ text: buildDailyPlanPrompt(context, attempt === 1) }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: GEMINI_RESPONSE_SCHEMA,
          },
        }),
      })
      if (!response.ok) {
        if (response.status === 429)
          return { plan: null, error: 'Gemini is temporarily rate-limited.' }
        if (response.status === 401 || response.status === 403)
          return {
            plan: null,
            error: 'Gemini credentials are invalid or expired.',
          }
        return { plan: null, error: 'Gemini is currently unavailable.' }
      }
      const json: {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      } | null = await response.json().catch(() => null)
      if (!json) continue
      const text = json.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
      if (!text) continue
      let parsedJson: unknown
      try {
        parsedJson = JSON.parse(text)
      } catch {
        continue
      }
      const parsed = GeminiDailyPlanSchema.safeParse(parsedJson)
      if (parsed.success) return { plan: { ...parsed.data, isFallback: false } }
    } catch {
      return { plan: null, error: 'Gemini could not be reached.' }
    }
  }
  return {
    plan: null,
    error: 'Gemini returned invalid structured output twice.',
  }
}
