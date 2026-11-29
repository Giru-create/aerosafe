// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as dailyPlanService from '../services/dailyPlan'
import { useDailyPlan } from './useDailyPlan'
import type { DailyPlan } from '../server/ai/schemas/dailyPlanSchema'
import type { PlanRequestContext } from '../services/dailyPlan'

const context = {
  language: 'English' as const,
  location: { name: 'Delhi', country: 'India', latitude: 28.6, longitude: 77.2, timezone: 'Asia/Kolkata' },
  currentDateTime: '2026-11-29T10:00:00.000Z',
  airQuality: { locationName: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India', timezone: 'Asia/Kolkata', retrievedAt: '2026-11-29T10:00:00.000Z', pollutants: { pm2_5: { value: 30, unit: 'µg/m³' }, pm10: { value: null, unit: 'µg/m³' }, nitrogenDioxide: { value: null, unit: 'µg/m³' }, ozone: { value: null, unit: 'µg/m³' }, carbonMonoxide: { value: null, unit: 'µg/m³' }, sulphurDioxide: { value: null, unit: 'µg/m³' } }, currentAqi: 100, category: 'Moderate' as const, forecast: [], trend: 'stable' as const, bestOutdoorWindow: null, worstOutdoorWindow: null, dataSource: 'Open-Meteo' as const, isDemoData: false },
  forecast: [],
  familyProfile: {
    version: 1 as const, consentAcknowledged: true, aiDataSharingAcknowledged: true,
    members: [{ id: '1', name: 'Member', ageGroup: 'Adult 18–59' as const, healthConditions: ['none'] as Array<'none'>, spendsOutdoors: false, outdoorMinutes: 30 }],
    routine: { commuteMode: 'car' as const, commuteTime: '30 minutes', exercise: 'none' as const, usualActivityTime: 'Morning', schoolOrOfficeTiming: '' },
    home: { purifierAvailable: 'no' as const, purifierLocation: 'none', cookingFuel: 'LPG' as const, kitchenExhaust: 'no' as const, ventilation: 'limited ventilation', smokeExposure: 'no' as const, budget: 'low cost' as const },
    preferences: { language: 'English' as const, alternatives: ['none'] as const },
    updatedAt: '2026-11-29T10:00:00.000Z',
  },
} satisfies PlanRequestContext

afterEach(() => vi.restoreAllMocks())

describe('useDailyPlan', () => {
  it('success, loading, fallback, retry and unknown-error behavior', async () => {
    const fallbackPlan: DailyPlan = {
      riskLevel: 'moderate', headline: 'Fallback', planGeneratedAt: '', dataSource: ['general-guidance'],
      dailySchedule: [], indoorActions: [], sustainableAlternatives: [], healthWarnings: [], dataLimitations: [], confidenceScore: 50, isFallback: true,
    }
    vi.spyOn(dailyPlanService, 'fetchDailyPlan')
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce(fallbackPlan)
    const { result } = renderHook(() => useDailyPlan())

    await act(async () => { await result.current.generate(context) })
    expect(result.current.plan?.isFallback).toBe(true)
    expect(result.current.error).toContain('Showing a rule-based fallback plan')

    act(() => result.current.retry())
    await vi.waitFor(() => expect(result.current.plan?.headline).toBe('Fallback'))
  })

  it('uses the generic fallback message for non-Error failures and ignores retry before a request', async () => {
    const fetch = vi.spyOn(dailyPlanService, 'fetchDailyPlan').mockRejectedValue('unavailable')
    const { result } = renderHook(() => useDailyPlan())
    act(() => result.current.retry())
    expect(fetch).not.toHaveBeenCalled()
    await act(async () => { await result.current.generate(context) })
    expect(result.current.error).toContain('The plan could not be generated.')
    expect(result.current.plan?.isFallback).toBe(true)
  })
})
