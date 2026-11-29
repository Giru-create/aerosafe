import { describe, expect, it } from 'vitest'
import { familyProfileSchema, householdMemberSchema } from './profile'

function profile(overrides: Record<string, unknown> = {}) {
  return {
    version: 1,
    consentAcknowledged: true,
    aiDataSharingAcknowledged: false,
    members: [
      {
        id: 'member-1',
        name: 'Sam',
        ageGroup: 'Adult 18–59',
        healthConditions: ['none'],
        spendsOutdoors: false,
        outdoorMinutes: 30,
      },
    ],
    routine: {
      commuteMode: 'car',
      commuteTime: '30 minutes',
      exercise: 'none',
      usualActivityTime: 'Morning',
      schoolOrOfficeTiming: '',
    },
    home: {
      purifierAvailable: 'yes',
      purifierLocation: 'bedroom',
      cookingFuel: 'LPG',
      kitchenExhaust: 'yes',
      ventilation: 'open windows',
      smokeExposure: 'no',
      budget: 'low cost',
    },
    preferences: { language: 'English', alternatives: ['none'] },
    updatedAt: '2026-11-29T10:00:00.000Z',
    ...overrides,
  }
}

describe('family profile schemas', () => {
  it('accepts a complete valid profile', () => {
    expect(familyProfileSchema.safeParse(profile()).success).toBe(true)
  })

  it('validates consent as a boolean field', () => {
    expect(
      familyProfileSchema.safeParse(profile({ consentAcknowledged: false }))
        .success,
    ).toBe(true)
  })

  it('rejects more than ten members', () => {
    const member = householdMemberSchema.parse(profile().members[0])
    expect(
      familyProfileSchema.safeParse(
        profile({
          members: Array.from({ length: 11 }, (_, index) => ({
            ...member,
            id: String(index),
          })),
        }),
      ).success,
    ).toBe(false)
  })
})
