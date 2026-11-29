import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateSustainableExplanations } from './sustainableExplanationClient'

const originalKey = process.env.GEMINI_API_KEY

afterEach(() => {
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY
  else process.env.GEMINI_API_KEY = originalKey
})

function responseWith(text: string): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text }] } }],
    }),
  } as Response
}

describe('sustainable explanation Gemini client', () => {
  it('does not make a network request if the server key is missing', async () => {
    delete process.env.GEMINI_API_KEY
    const fetchImpl = vi.fn()
    const result = await generateSustainableExplanations(
      {},
      ['transit'],
      fetchImpl,
    )
    expect(result.explanations).toBeNull()
    expect(result.error).toContain('not configured')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('parses structured output and verifies the exact requested recommendation IDs', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const fetchImpl = vi.fn(async () =>
      responseWith(
        JSON.stringify({
          explanations: [
            {
              id: 'transit',
              explanation:
                'Shared travel may reduce per-person emissions depending on occupancy.',
            },
          ],
        }),
      ),
    )
    const result = await generateSustainableExplanations(
      { recommendations: [] },
      ['transit'],
      fetchImpl,
    )
    expect(result.explanations).toEqual([
      {
        id: 'transit',
        explanation:
          'Shared travel may reduce per-person emissions depending on occupancy.',
      },
    ])
    expect(fetchImpl).toHaveBeenCalledOnce()
  })

  it('returns a fallback result for invalid structured output', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const result = await generateSustainableExplanations(
      {},
      ['transit'],
      vi.fn(async () => responseWith('not json')),
    )
    expect(result.explanations).toBeNull()
    expect(result.error).toContain('invalid explanation JSON')
  })
})
