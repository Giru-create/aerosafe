// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDemoSnapshot } from '../../services/airQuality'
import { explainSustainableRecommendations } from '../../services/sustainableExplanation'
import type { FamilyProfile } from '../../types/profile'
import { assessFamilyRisk } from '../../utils/riskEngine'
import { useSustainablePlan } from './useSustainablePlan'

vi.mock('../../services/sustainableExplanation', () => ({
  explainSustainableRecommendations: vi.fn(),
}))

const snapshot = createDemoSnapshot({
  name: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
})
const location = {
  name: snapshot.locationName,
  latitude: snapshot.latitude,
  longitude: snapshot.longitude,
  country: snapshot.country,
}
const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [{
    id: 'adult',
    name: 'Test adult',
    ageGroup: 'Adult 18–59',
    healthConditions: ['none'],
    spendsOutdoors: false,
    outdoorMinutes: 0,
  }],
  routine: {
    commuteMode: 'car',
    commuteTime: '30 minutes',
    exercise: 'none',
    usualActivityTime: 'Morning',
    schoolOrOfficeTiming: '',
  },
  home: {
    purifierAvailable: 'no',
    purifierLocation: 'none',
    cookingFuel: 'LPG',
    kitchenExhaust: 'yes',
    ventilation: 'limited ventilation',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['none'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}
const risk = assessFamilyRisk(snapshot, profile)

beforeEach(() => vi.clearAllMocks())

describe('useSustainablePlan', () => {
  it('filters a stale-location snapshot and creates a plan only after planning', () => {
    const { result } = renderHook(() => useSustainablePlan({
      snapshot,
      location: { ...location, latitude: 0, longitude: 0 },
      profile: null,
      risk: null,
    }))
    expect(result.current.snapshot).toBeNull()
    expect(result.current.plan).toBeNull()

    const matching = renderHook(() => useSustainablePlan({
      snapshot,
      location,
      profile: null,
      risk: null,
    }))
    act(() => matching.result.current.setHasPlanned(true))
    expect(matching.result.current.plan).not.toBeNull()
    act(() => matching.result.current.toggleOption('public-transport'))
    expect(matching.result.current.availableOptions).toContain('public-transport')
  })

  it('shows successful, fallback and thrown explanation outcomes', async () => {
    const { result } = renderHook(() => useSustainablePlan({
      snapshot,
      location: null,
      profile,
      risk,
    }))
    act(() => result.current.setHasPlanned(true))

    vi.mocked(explainSustainableRecommendations).mockResolvedValueOnce({
      isFallback: false,
      explanations: [{ id: 'recommendation', explanation: 'Helpful context' }],
    } as never)
    await act(async () => result.current.explainPlan())
    await waitFor(() => expect(result.current.explanationResult?.explanations).toEqual({
      recommendation: 'Helpful context',
    }))

    vi.mocked(explainSustainableRecommendations).mockResolvedValueOnce({
      isFallback: true,
      message: 'Fallback explanation',
      explanations: [],
    } as never)
    await act(async () => result.current.explainPlan())
    expect(result.current.explanationResult?.message).toBe('Fallback explanation')

    vi.mocked(explainSustainableRecommendations).mockRejectedValueOnce(new Error('Network failed'))
    await act(async () => result.current.explainPlan())
    expect(result.current.explanationResult?.message).toContain('Network failed')
    expect(result.current.isExplaining).toBe(false)
  })

  it('does not request an explanation without the required consent and context', async () => {
    const { result } = renderHook(() => useSustainablePlan({
      snapshot,
      location: null,
      profile: null,
      risk: null,
    }))
    act(() => result.current.setHasPlanned(true))
    await act(async () => result.current.explainPlan())
    expect(explainSustainableRecommendations).not.toHaveBeenCalled()
  })
})
