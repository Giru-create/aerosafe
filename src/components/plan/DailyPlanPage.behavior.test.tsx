// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DailyPlanPage } from './DailyPlanPage'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import { PROFILE_STORAGE_KEY } from '../../services/profileStorage'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { FamilyProfile } from '../../types/profile'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { useDailyPlan } from '../../hooks/useDailyPlan'

vi.mock('../../hooks/useDailyPlan', () => ({ useDailyPlan: vi.fn() }))

const profile: FamilyProfile = {
  version: 1, consentAcknowledged: true, aiDataSharingAcknowledged: true,
  members: [{ id: 'm1', name: 'Member', ageGroup: 'Adult 18–59', healthConditions: ['none'], spendsOutdoors: false, outdoorMinutes: 30 }],
  routine: { commuteMode: 'car', commuteTime: '30 minutes', exercise: 'none', usualActivityTime: 'Morning', schoolOrOfficeTiming: '' },
  home: { purifierAvailable: 'no', purifierLocation: 'none', cookingFuel: 'LPG', kitchenExhaust: 'yes', ventilation: 'open windows', smokeExposure: 'no', budget: 'low cost' },
  preferences: { language: 'English', alternatives: ['none'] }, updatedAt: '2026-11-29T10:00:00.000Z',
}
const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India', timezone: 'UTC', retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: { pm2_5: { value: 30, unit: 'µg/m³' }, pm10: { value: null, unit: 'µg/m³' }, nitrogenDioxide: { value: null, unit: 'µg/m³' }, ozone: { value: null, unit: 'µg/m³' }, carbonMonoxide: { value: null, unit: 'µg/m³' }, sulphurDioxide: { value: null, unit: 'µg/m³' } },
  currentAqi: 100, category: 'Moderate', forecast: [], trend: 'stable', bestOutdoorWindow: null, worstOutdoorWindow: null, dataSource: 'Open-Meteo', isDemoData: false,
}
const plan: DailyPlan = {
  riskLevel: 'moderate', headline: 'Keep outdoor time flexible.', planGeneratedAt: '2026-11-29T10:00:00.000Z', dataSource: ['live', 'forecast', 'user-profile'],
  dailySchedule: [{ time: '6 PM', activity: 'Exercise', recommendedAction: 'Move walking to a lower forecast window.', reason: 'The forecast indicates lower PM2.5 earlier.', estimatedImpact: 'May reduce exposure.', confidence: 'medium', category: 'exercise' }],
  indoorActions: [], sustainableAlternatives: [], healthWarnings: ['Follow local advisories.'], dataLimitations: ['Forecasts can change.'], confidenceScore: 70, isFallback: true,
}

const hook = vi.mocked(useDailyPlan)
const generate = vi.fn()
const retry = vi.fn()
function setHook(values: Partial<ReturnType<typeof useDailyPlan>> = {}) {
  hook.mockReturnValue({ plan: null, isLoading: false, error: null, generate, retry, ...values })
}
function renderPage(currentSnapshot: AirQualitySnapshot | null = snapshot) {
  return render(<AccessibilityProvider><DailyPlanPage snapshot={currentSnapshot} /></AccessibilityProvider>)
}

beforeEach(() => {
  window.localStorage.clear()
  setHook()
  generate.mockClear()
  retry.mockClear()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('DailyPlanPage behavior', () => {
  it('shows location, profile and sharing-consent empty states', async () => {
    const user = userEvent.setup()
    renderPage(null)
    expect(screen.getByText(/Choose a location first/)).toBeTruthy()
    cleanup()
    renderPage()
    expect(screen.getByRole('link', { name: 'Create a Family Profile' })).toBeTruthy()
    cleanup()
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({ ...profile, aiDataSharingAcknowledged: false }))
    renderPage()
    expect(screen.getByRole('heading', { name: 'Choose whether to use Gemini' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Continue and send plan context' }))
    expect(JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? '{}').aiDataSharingAcknowledged).toBe(true)
  })

  it('announces loading and retries an error state', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile))
    setHook({ isLoading: true })
    const { rerender } = renderPage()
    expect(screen.getByRole('status', { name: 'Generating your daily smog plan' })).toBeTruthy()
    setHook({ error: 'Service offline' })
    rerender(<AccessibilityProvider><DailyPlanPage snapshot={snapshot} /></AccessibilityProvider>)
    expect(screen.getByRole('alert').textContent).toContain('Service offline')
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('renders fallback results, copies and regenerates the plan', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile))
    setHook({ plan })
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    renderPage()
    expect(screen.getByRole('heading', { name: plan.headline })).toBeTruthy()
    expect(screen.getByText('Rule-based fallback plan')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Copy plan' }))
    expect(writeText).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Regenerate plan' }))
    expect(generate).toHaveBeenCalled()
  })
})
