import { describe, expect, it } from 'vitest'
import { SustainableExplanationSchema } from './sustainableExplanationSchema'

describe('sustainable explanation schema', () => {
  it('accepts a grounded explanation', () => {
    expect(
      SustainableExplanationSchema.safeParse({
        explanations: [
          {
            id: 'transit',
            explanation:
              'Shared travel may use less fuel per passenger, depending on occupancy.',
          },
        ],
      }).success,
    ).toBe(true)
  })

  it('rejects medical guarantees and unsupported numeric impact claims', () => {
    expect(
      SustainableExplanationSchema.safeParse({
        explanations: [
          { id: 'transit', explanation: 'This will prevent illness.' },
        ],
      }).success,
    ).toBe(false)
    expect(
      SustainableExplanationSchema.safeParse({
        explanations: [{ id: 'transit', explanation: 'You save 10 kg CO2e.' }],
      }).success,
    ).toBe(false)
    expect(
      SustainableExplanationSchema.safeParse({
        explanations: [
          { id: 'transit', explanation: 'This will prevent asthma.' },
        ],
      }).success,
    ).toBe(false)
  })
})
