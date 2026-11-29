import { describe, expect, it, vi } from 'vitest'
import { requestGeminiChat } from './chatClient'
import type { ChatRequest } from './schemas/chatSchema'

const validRequest: ChatRequest = {
  message: 'How should I plan my morning jog today?',
  language: 'English',
  currentAqi: 120,
  pollutantPm25: 45,
  contextSummary: 'Delhi, India. Current AQI: 120 (Moderate).',
}

describe('requestGeminiChat', () => {
  it('sends prompt to Gemini and returns sanitized reply', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'Jog indoors or wait until the evening window.' }],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    )

    const reply = await requestGeminiChat(validRequest, 'test-api-key', fetchImpl)
    expect(reply).toBe('Jog indoors or wait until the evening window.')
    expect(fetchImpl).toHaveBeenCalledOnce()
    const [url, init] = fetchImpl.mock.calls[0]!
    expect(String(url)).toContain('gemini-2.5-flash:generateContent')
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'test-api-key' })
  })

  it('handles parts with undefined text and truncates long replies', async () => {
    const longText = 'a'.repeat(4000)
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: undefined }, { text: longText }],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    )

    const reply = await requestGeminiChat(validRequest, 'test-api-key', fetchImpl)
    expect(reply.length).toBe(3000)
  })

  it('throws error when response is not ok', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('Service Unavailable', { status: 503 }),
    )

    await expect(
      requestGeminiChat(validRequest, 'test-api-key', fetchImpl),
    ).rejects.toThrow('The chat model is unavailable.')
  })

  it('throws error when response candidate has empty reply', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '   ' }] } }],
        }),
        { status: 200 },
      ),
    )

    await expect(
      requestGeminiChat(validRequest, 'test-api-key', fetchImpl),
    ).rejects.toThrow('The chat model returned no reply.')
  })

  it('throws error when response has no candidates', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200 }),
    )

    await expect(
      requestGeminiChat(validRequest, 'test-api-key', fetchImpl),
    ).rejects.toThrow('The chat model returned no reply.')
  })
})
