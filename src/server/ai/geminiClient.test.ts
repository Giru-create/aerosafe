import { describe, expect, it, vi } from 'vitest'
import { generateDailyPlan } from './geminiClient'

const validPlan = {
  riskLevel: 'moderate',
  headline: 'Keep outdoor time flexible.',
  planGeneratedAt: '2026-11-29T10:00:00.000Z',
  dataSource: ['live'],
  dailySchedule: [
    {
      time: '6 PM',
      activity: 'Errands',
      recommendedAction: 'Keep errands short.',
      reason: 'Lower-exposure planning.',
      estimatedImpact: 'May reduce exposure.',
      confidence: 'medium',
      category: 'errands',
    },
  ],
  indoorActions: [],
  sustainableAlternatives: [],
  healthWarnings: ['Follow local advisories.'],
  dataLimitations: ['Forecasts can change.'],
  confidenceScore: 70,
  isFallback: false,
}

describe('Gemini client', () => {
  it('parses valid structured JSON', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: JSON.stringify(validPlan) }] } },
          ],
        }),
        { status: 200 },
      ),
    )
    const result = await generateDailyPlan({}, fetchImpl)
    expect(result.plan?.headline).toBe(validPlan.headline)
  })

  it('retries invalid JSON once', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'not json' }] } }],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: 'still not json' }] } }],
          }),
          { status: 200 },
        ),
      )
    const result = await generateDailyPlan({}, fetchImpl)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(result.plan).toBeNull()
  })

  it('handles missing API keys', async () => {
    delete process.env.GEMINI_API_KEY
    const result = await generateDailyPlan({}, vi.fn())
    expect(result.error).toContain('not configured')
  })

  it('handles 429, 401 and malformed Gemini envelopes', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const fetch429 = vi.fn().mockResolvedValue(new Response('{}', { status: 429 }))
    expect((await generateDailyPlan({}, fetch429)).error).toContain('rate-limited')
    const fetch401 = vi.fn().mockResolvedValue(new Response('{}', { status: 401 }))
    expect((await generateDailyPlan({}, fetch401)).error).toContain('credentials')
    const malformedJson = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    const result = await generateDailyPlan({}, malformedJson)
    expect(result.plan).toBeNull()
  })

  it('handles transport exceptions', async () => {
    process.env.GEMINI_API_KEY = 'test-key'
    const result = await generateDailyPlan({}, vi.fn().mockRejectedValue(new Error('timeout')))
    expect(result.error).toContain('could not be reached')
  })
})
