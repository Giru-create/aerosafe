import type { NextFunction, Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { chatRequestSchema } from '../ai/schemas/chatSchema'
import { createChatHandler, chatRateLimit } from './chat'

const requestBody = {
  message: 'Is it safe to go out?',
  history: [],
  context: {
    location: {
      name: 'Delhi',
      country: 'India',
      latitude: 28.6,
      longitude: 77.2,
      timezone: 'Asia/Kolkata',
    },
    currentAQI: 180,
    pollutants: {
      pm2_5: 92,
      pm10: null,
      nitrogenDioxide: null,
      ozone: null,
      carbonMonoxide: null,
      sulphurDioxide: null,
    },
    forecast: [],
    familyProfile: null,
    currentPlan: null,
  },
}

function fakeResponse() {
  return {
    json: vi.fn(),
    status: vi.fn().mockReturnThis(),
  } as unknown as Response
}

describe('chat request validation', () => {
  it('rejects empty, oversized, and malformed input', () => {
    expect(
      chatRequestSchema.safeParse({ ...requestBody, message: '  ' }).success,
    ).toBe(false)
    expect(
      chatRequestSchema.safeParse({ ...requestBody, message: 'x'.repeat(501) })
        .success,
    ).toBe(false)
    expect(
      chatRequestSchema.safeParse({
        ...requestBody,
        history: Array.from({ length: 7 }, () => ({
          user: 'question',
          assistant: 'answer',
        })),
      }).success,
    ).toBe(false)
    expect(
      chatRequestSchema.safeParse({
        ...requestBody,
        context: { currentAQI: 'high' },
      }).success,
    ).toBe(false)
  })

  it('strips control characters from accepted user text', () => {
    const parsed = chatRequestSchema.parse({
      ...requestBody,
      message: 'AQI\u0000\u202e today?',
    })
    expect(parsed.message).toBe('AQI today?')
  })
})

describe('chat route fallback', () => {
  it('responds with the grounded fallback when Gemini is not configured', async () => {
    const request = { body: requestBody } as Request
    const response = fakeResponse()
    const handler = createChatHandler(vi.fn(), () => undefined)

    await handler(request, response)

    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'fallback' }),
    )
    const result = vi.mocked(response.json).mock.calls[0]?.[0] as {
      reply: string
    }
    expect(result.reply).toContain('PM2.5 92 µg/m³')
    expect(result.reply).toContain('elevated')
  })

  it('describes low supplied PM2.5 cautiously without guaranteeing safe air', async () => {
    const lowRequest = {
      ...requestBody,
      context: {
        ...requestBody.context,
        currentAQI: 40,
        pollutants: { ...requestBody.context.pollutants, pm2_5: 12 },
      },
    }
    const response = fakeResponse()
    const handler = createChatHandler(vi.fn(), () => undefined)

    await handler({ body: lowRequest } as Request, response)

    const result = vi.mocked(response.json).mock.calls[0]?.[0] as {
      reply: string
    }
    expect(result.reply).toContain('PM2.5 12 µg/m³')
    expect(result.reply).toContain('relatively lower')
    expect(result.reply).toContain('does not guarantee safe air')
  })

  it('uses the rule-based reply when the model request fails', async () => {
    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error('offline'))
    const request = { body: requestBody } as Request
    const response = fakeResponse()
    const handler = createChatHandler(failingFetch, () => 'server-only-key')

    await handler(request, response)

    expect(failingFetch).toHaveBeenCalledOnce()
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'fallback' }),
    )
  })

  it('blocks requests beyond the per-IP limit', () => {
    const request = { ip: `chat-test-${crypto.randomUUID()}` } as Request
    const response = {
      setHeader: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response
    const next = vi.fn() as NextFunction

    for (let count = 0; count < 21; count += 1) {
      chatRateLimit(request, response, next)
    }

    expect(next).toHaveBeenCalledTimes(20)
    expect(response.status).toHaveBeenCalledWith(429)
  })

  it('handles invalid request context and returns successful AI replies', async () => {
    const handler = createChatHandler()
    const badResponse = fakeResponse()
    await handler({ body: { invalid: true } } as Request, badResponse)
    expect(badResponse.status).toHaveBeenCalledWith(400)
    expect(badResponse.json).toHaveBeenCalledWith({
      error: 'Please send a valid message and chat context.',
    })

    // Successful AI reply
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Grounded AI reply' }] } }],
        }),
        { status: 200 },
      ),
    )
    const aiHandler = createChatHandler(fetchImpl, () => 'valid-api-key')
    const aiResponse = fakeResponse()
    await aiHandler({ body: requestBody } as Request, aiResponse)
    expect(aiResponse.json).toHaveBeenCalledWith({
      reply: 'Grounded AI reply',
      source: 'ai',
    })
  })
})
