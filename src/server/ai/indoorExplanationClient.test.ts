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
})
