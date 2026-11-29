import { describe, expect, it } from 'vitest'
import {
  estimateEmissionsChange,
  estimateTripEmissions,
  normalizeCommuteMode,
} from './emissions'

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
  })

  it('does not report savings when the alternative has higher estimated emissions', () => {
    expect(estimateEmissionsChange(10, 'bus', 'car')?.impact).toBe('higher')
    expect(estimateEmissionsChange(10, 'walking', 'cycling')?.impact).toBe('similar')
    expect(estimateEmissionsChange(Number.NaN, 'car', 'bus')).toBeNull()
  })
})
