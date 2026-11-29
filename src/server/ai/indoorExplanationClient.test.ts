import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateIndoorExplanations } from './indoorExplanationClient'

const originalApiKey = process.env.GEMINI_API_KEY

afterEach(() => {
  if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = originalApiKey
})

function responseWith(text: string): Response {
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text }] } }],
    }),
    { status: 200 },
  )
}

describe('indoor Gemini explanation client', () => {
  it('parses valid structured output and requires exactly the supplied IDs', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      responseWith(
        JSON.stringify({
          explanations: [
            {
              id: 'purifier',
              explanation:
                'A maintained purifier may reduce particles in this room.',
            },
          ],
        }),
      ),
    )

    const result = await generateIndoorExplanations(
      { recommendations: [{ id: 'purifier' }] },
      ['purifier'],
      fetchImpl,
    )

    expect(result.explanations?.[0]?.id).toBe('purifier')
    expect(fetchImpl).toHaveBeenCalledOnce()
  })

  it('uses the rule-based explanation path when Gemini is not configured', async () => {
    delete process.env.GEMINI_API_KEY
    const fetchImpl = vi.fn<typeof fetch>()

    const result = await generateIndoorExplanations({}, ['purifier'], fetchImpl)

    expect(result.explanations).toBeNull()
    expect(result.error).toContain('not configured')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('rejects invalid JSON, schema-invalid output, and unrequested recommendation IDs', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const responses = [
      responseWith('{invalid'),
      responseWith(
        JSON.stringify({ explanations: [{ id: 'purifier', explanation: '' }] }),
      ),
      responseWith(
        JSON.stringify({
          explanations: [
            { id: 'new-action', explanation: 'Extra recommendation.' },
          ],
        }),
      ),
      responseWith(
        JSON.stringify({
          explanations: [
            { id: 'purifier', explanation: 'This will prevent disease.' },
          ],
        }),
      ),
    ]

    for (const response of responses) {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response)
      const result = await generateIndoorExplanations(
        {},
        ['purifier'],
        fetchImpl,
      )
      expect(result.explanations).toBeNull()
      expect(result.error).toBeDefined()
    }
  })

  it('maps HTTP errors (429, 401, 500), empty text, and network failures to clear errors', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    
    // 429 Rate limited
    const fetch429 = vi.fn<typeof fetch>().mockResolvedValue(new Response('Rate limited', { status: 429 }))
    const res429 = await generateIndoorExplanations({}, ['purifier'], fetch429)
    expect(res429.error).toContain('temporarily rate-limited')

    // 401 Unauthorized
    const fetch401 = vi.fn<typeof fetch>().mockResolvedValue(new Response('Unauthorized', { status: 401 }))
    const res401 = await generateIndoorExplanations({}, ['purifier'], fetch401)
    expect(res401.error).toContain('credentials are invalid or expired')

    // 500 Server error
    const fetch500 = vi.fn<typeof fetch>().mockResolvedValue(new Response('Internal Error', { status: 500 }))
    const res500 = await generateIndoorExplanations({}, ['purifier'], fetch500)
    expect(res500.error).toContain('currently unavailable')

    // Empty text
    const fetchEmpty = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '' }] } }] }), { status: 200 })
    )
    const resEmpty = await generateIndoorExplanations({}, ['purifier'], fetchEmpty)
    expect(resEmpty.error).toContain('empty explanation')

    // Network timeout / exception
    const fetchFail = vi.fn<typeof fetch>().mockRejectedValue(new Error('Network error'))
    const resFail = await generateIndoorExplanations({}, ['purifier'], fetchFail)
    expect(resFail.error).toContain('could not be reached')
  })
})
