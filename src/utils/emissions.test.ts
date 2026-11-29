import { describe, expect, it } from 'vitest'
import {
  estimateEmissionsChange,
  estimateTripEmissions,
  normalizeCommuteMode,
  preferredOptions,
} from './emissions'
import type { FamilyProfile } from '../types/profile'

describe('sustainable travel emissions estimates', () => {
  it('uses the documented generic factors for a round-trip comparison', () => {
    expect(estimateTripEmissions(10, 'car')).toBeCloseTo(1.92)
    expect(estimateEmissionsChange(10, 'car', 'public-transport')).toEqual({
      baselineKg: 1.92,
      alternativeKg: 0.6,
      savedKg: 1.32,
      impact: 'lower',
    })
    expect(estimateEmissionsChange(10, 'car', 'carpool')?.savedKg).toBe(0.96)
  })

  it('does not estimate without a positive user-provided distance or known mode', () => {
    expect(estimateTripEmissions(null, 'car')).toBeNull()
    expect(estimateTripEmissions(0, 'car')).toBeNull()
    expect(estimateTripEmissions(10, 'other')).toBeNull()
    expect(normalizeCommuteMode('two-wheeler')).toBe('motorcycle')
    expect(normalizeCommuteMode('metro/train')).toBe('rail')
    expect(normalizeCommuteMode('walking')).toBe('walking')
    expect(normalizeCommuteMode('cycling')).toBe('cycling')
    expect(normalizeCommuteMode('bus')).toBe('bus')
    expect(normalizeCommuteMode('work from home')).toBe('remote')
    expect(normalizeCommuteMode('unrecognized-mode')).toBe('other')
    expect(normalizeCommuteMode(undefined)).toBe('other')
  })

  it('extracts preferred options from family profile', () => {
    expect(preferredOptions(null)).toEqual([])
    
    const profile = (alternatives: string[]): FamilyProfile => ({
      version: 1,
      consentAcknowledged: true,
      aiDataSharingAcknowledged: false,
      members: [],
      routine: { commuteMode: 'car', commuteTime: '', exercise: 'none', usualActivityTime: '', schoolOrOfficeTiming: '' },
      home: { purifierAvailable: 'no', purifierLocation: 'none', cookingFuel: 'LPG', kitchenExhaust: 'no', ventilation: 'unsure', smokeExposure: 'no', budget: 'low cost' },
      preferences: { language: 'English', alternatives: alternatives as unknown as FamilyProfile['preferences']['alternatives'] },
      updatedAt: '',
    })

    expect(preferredOptions(profile(['public transport', 'carpooling']))).toEqual(['public-transport', 'carpool'])
    expect(preferredOptions(profile(['EV', 'walking', 'cycling', 'unknown']))).toEqual(['electric-vehicle', 'walking', 'cycling'])
    expect(preferredOptions(profile([]))).toEqual([])
  })

  it('does not report savings when the alternative has higher estimated emissions', () => {
    expect(estimateEmissionsChange(10, 'bus', 'car')?.impact).toBe('higher')
    expect(estimateEmissionsChange(10, 'walking', 'cycling')?.impact).toBe('similar')
    expect(estimateEmissionsChange(Number.NaN, 'car', 'bus')).toBeNull()
  })
})
