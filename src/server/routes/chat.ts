import type { Request, Response } from 'express'
import { createRateLimiter } from '../rateLimit'
import { requestGeminiChat } from '../ai/chatClient'
import { chatRequestSchema } from '../ai/schemas/chatSchema'
import { createChatFallback } from '../../utils/chatFallback'

const chatRates = new Map<string, { count: number; resetAt: number }>()

export const chatRateLimit = createRateLimiter(20, 60 * 1000, chatRates)

/**
 * Creates an injectable handler so route behavior can be tested without network access.
 */
export function createChatHandler(
  fetchImpl: typeof fetch = fetch,
  getApiKey: () => string | undefined = () => process.env.GEMINI_API_KEY,
) {
  return async function chatHandler(
    request: Request,
    response: Response,
  ): Promise<void> {
    const parsed = chatRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      response
        .status(400)
        .json({ error: 'Please send a valid message and chat context.' })
      return
    }

    const fallbackReply = createChatFallback(parsed.data)
    const apiKey = getApiKey()
    if (!apiKey) {
      response.json({ reply: fallbackReply, source: 'fallback' })
      return
    }

    try {
      const reply = await requestGeminiChat(parsed.data, apiKey, fetchImpl)
      response.json({ reply, source: 'ai' })
    } catch {
      response.json({ reply: fallbackReply, source: 'fallback' })
    }
  }
}

export const chatHandler = createChatHandler()
