import { describe, expect, it } from 'vitest'
import type { FamilyProfile } from '../types/profile'
import {
  addMember,
  loadFamilyProfile,
  removeMember,
  resetFamilyProfile,
  saveFamilyProfile,
  updateMember,
  PROFILE_STORAGE_KEY,
} from './profileStorage'

class MockStorage implements Storage {
  private values = new Map<string, string>()
  get length() {
    return this.values.size
  }
  clear() {
    this.values.clear()
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [
    {
      id: '1',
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
}

describe('family profile storage', () => {
  it('saves and loads a profile', () => {
    const storage = new MockStorage()
    expect(saveFamilyProfile(profile, storage)).toBe(true)
    expect(loadFamilyProfile(storage)?.members[0]?.name).toBe('Sam')
  })

  it('recovers safely from corrupted JSON', () => {
    const storage = new MockStorage()
    storage.setItem(PROFILE_STORAGE_KEY, '{bad')
    expect(loadFamilyProfile(storage)).toBeNull()
    expect(storage.getItem(PROFILE_STORAGE_KEY)).toBeNull()
  })

  it('adds, edits, removes, and resets members', () => {
    const added = addMember(profile, {
      ...profile.members[0]!,
      id: '2',
      name: 'Alex',
    })
    expect(added.members).toHaveLength(2)
    const edited = updateMember(added, { ...added.members[1]!, name: 'Taylor' })
    expect(edited.members[1]?.name).toBe('Taylor')
    expect(removeMember(edited, '2').members).toHaveLength(1)
    const storage = new MockStorage()
    storage.setItem(PROFILE_STORAGE_KEY, 'value')
    resetFamilyProfile(storage)
    expect(storage.getItem(PROFILE_STORAGE_KEY)).toBeNull()
  })

  it('does not exceed ten members', () => {
    let result = profile
    for (let index = 0; index < 10; index += 1) {
      result = addMember(result, { ...profile.members[0]!, id: String(index) })
    }
    expect(result.members).toHaveLength(10)
  })
})
