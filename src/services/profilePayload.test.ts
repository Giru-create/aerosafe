import { describe, expect, it } from 'vitest'
import type { FamilyProfile } from '../types/profile'
import { toAiFamilyProfile } from './profilePayload'

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [
    {
      id: 'private-id',
      name: 'Private name',
      ageGroup: 'Child 5–12',
      healthConditions: ['asthma'],
      spendsOutdoors: true,
      outdoorMinutes: 45,
    },
  ],
  routine: {
    commuteMode: 'car',
    commuteTime: '20 minutes',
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
  preferences: { language: 'English', alternatives: ['public transport'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

describe('AI profile payload', () => {
  it('omits identifying profile fields and timestamps', () => {
    const payload = toAiFamilyProfile(profile)
    expect(JSON.stringify(payload)).not.toContain('Private name')
    expect(JSON.stringify(payload)).not.toContain('private-id')
    expect(JSON.stringify(payload)).not.toContain(profile.updatedAt)
    expect(payload.members[0]?.ageGroup).toBe('Child 5–12')
  })

  it('requires explicit sharing consent', () => {
    expect(() =>
      toAiFamilyProfile({ ...profile, aiDataSharingAcknowledged: false }),
    ).toThrow('Consent is required')
  })
})
