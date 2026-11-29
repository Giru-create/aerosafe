import { z } from 'zod'
import { buildChatPrompt, CHAT_SYSTEM_PROMPT } from './prompts/chatPrompt'
import type { ChatRequest } from './schemas/chatSchema'
import { sanitizeChatText } from './schemas/chatSchema'

const geminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional() }))
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
})

/**
 * Requests a brief grounded reply from Gemini using a server-only API key.
 */
export async function requestGeminiChat(
  input: ChatRequest,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const response = await fetchImpl(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: CHAT_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: buildChatPrompt(input) }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
      }),
    },
  )

  if (!response.ok) throw new Error('The chat model is unavailable.')

  const parsed = geminiResponseSchema.safeParse(await response.json())
  const answer = parsed.success
    ? parsed.data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim()
    : undefined
  const reply = answer ? sanitizeChatText(answer).slice(0, 3000) : ''
  if (!reply) throw new Error('The chat model returned no reply.')
  return reply
}
