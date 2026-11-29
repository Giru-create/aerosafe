import { describe, expect, it } from 'vitest'
import {
  estimateCO2Savings,
  estimateExposureReduction,
  estimateIndoorBenefit,
  estimateMaskBenefit,
} from './impactModel'

describe('deterministic impact model', () => {
  it('estimates the dose-proxy reduction when moving a jog from 7 PM to 1 PM', () => {
    const result = estimateExposureReduction({
      baselineSchedule: [
        { time: '19:00', outdoorMinutes: 30, intensity: 'jogging' },
      ],
      plannedSchedule: [
        { time: '13:00', outdoorMinutes: 30, intensity: 'jogging' },
      ],
      hourlyPM2_5: [
        { time: '19:00', value: 185, source: 'forecast' },
        { time: '13:00', value: 92, source: 'forecast' },
      ],
    })

    expect(result.value).toBe(50.27)
    expect(result.confidence).toBe('forecast')
    expect(result.limitation).toContain(
      'does not estimate personal inhaled dose',
    )
  })

  it('returns no exposure estimate when schedule readings are missing', () => {
    const result = estimateExposureReduction({
      baselineSchedule: [
        { time: '19:00', outdoorMinutes: 30, intensity: 'walking' },
      ],
      plannedSchedule: [
        { time: '13:00', outdoorMinutes: 30, intensity: 'walking' },
      ],
      hourlyPM2_5: [],
    })

    expect(result.value).toBeNull()
    expect(result.confidence).toBe('general')
  })

  it('handles a zero-distance trip and unknown transport modes', () => {
    expect(
      estimateCO2Savings({ distanceKm: 0, fromMode: 'car', toMode: 'bus' })
        .value,
    ).toBe(0)
    expect(
      estimateCO2Savings({ distanceKm: 10, fromMode: 'unknown', toMode: 'bus' })
        .value,
    ).toBeNull()
  })

  it('rejects NaN and negative numeric inputs', () => {
    expect(() =>
      estimateExposureReduction({
        baselineSchedule: [
          { time: '19:00', outdoorMinutes: Number.NaN, intensity: 'jogging' },
        ],
        plannedSchedule: [
          { time: '13:00', outdoorMinutes: 20, intensity: 'jogging' },
        ],
        hourlyPM2_5: [],
      }),
    ).toThrow()
    expect(() =>
      estimateCO2Savings({ distanceKm: -1, fromMode: 'car', toMode: 'bus' }),
    ).toThrow()
    expect(() =>
      estimateCO2Savings({
        distanceKm: Number.NaN,
        fromMode: 'car',
        toMode: 'bus',
      }),
    ).toThrow()
  })

  it('returns cautious mask and qualitative indoor estimates', () => {
    expect(estimateMaskBenefit({ maskType: 'N95' }).range.maximumPercent).toBe(
      95,
    )
    expect(estimateMaskBenefit({ maskType: 'N95' }).limitation).toContain(
      'depends on fit and consistent use',
    )
    expect(
      estimateIndoorBenefit({
        purifier: true,
        windowsClosed: true,
        exhaustOn: true,
      }).value,
    ).toBe('High')
    expect(
      estimateIndoorBenefit({
        purifier: false,
        windowsClosed: false,
        exhaustOn: false,
      }).value,
    ).toBe('Low')
  })
})
