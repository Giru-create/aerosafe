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

  it('maps HTTP errors (429, 403, 500), empty responses, and network exceptions', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    
    // 429
    const fetch429 = vi.fn<typeof fetch>().mockResolvedValue(new Response('Rate limited', { status: 429 }))
    const res429 = await generateSustainableExplanations({}, ['transit'], fetch429)
    expect(res429.error).toContain('temporarily rate-limited')

    // 403
    const fetch403 = vi.fn<typeof fetch>().mockResolvedValue(new Response('Forbidden', { status: 403 }))
    const res403 = await generateSustainableExplanations({}, ['transit'], fetch403)
    expect(res403.error).toContain('credentials are invalid or expired')

    // 500
    const fetch500 = vi.fn<typeof fetch>().mockResolvedValue(new Response('Server Error', { status: 500 }))
    const res500 = await generateSustainableExplanations({}, ['transit'], fetch500)
    expect(res500.error).toContain('currently unavailable')

    // Empty text
    const fetchEmpty = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '' }] } }] }), { status: 200 })
    )
    const resEmpty = await generateSustainableExplanations({}, ['transit'], fetchEmpty)
    expect(resEmpty.error).toContain('empty explanation')

    // Invalid schema data
    const fetchBadData = vi.fn<typeof fetch>().mockResolvedValue(
      responseWith(JSON.stringify({ explanations: [{ id: 'transit', explanation: '' }] }))
    )
    const resBadData = await generateSustainableExplanations({}, ['transit'], fetchBadData)
    expect(resBadData.error).toContain('invalid explanation data')

    // ID mismatch
    const fetchMismatch = vi.fn<typeof fetch>().mockResolvedValue(
      responseWith(JSON.stringify({ explanations: [{ id: 'other', explanation: 'Explanation' }] }))
    )
    const resMismatch = await generateSustainableExplanations({}, ['transit'], fetchMismatch)
    expect(resMismatch.error).toContain('did not explain exactly')

    // Network error
    const fetchFail = vi.fn<typeof fetch>().mockRejectedValue(new Error('Connection dropped'))
    const resFail = await generateSustainableExplanations({}, ['transit'], fetchFail)
    expect(resFail.error).toContain('could not be reached')
  })
})
