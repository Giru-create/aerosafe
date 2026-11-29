// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import { createDemoSnapshot } from '../../services/airQuality'
import { explainIndoorRecommendations } from '../../services/indoorExplanation'
import type { FamilyProfile } from '../../types/profile'
import { IndoorAirCoachPage } from './IndoorAirCoachPage'

vi.mock('../../services/indoorExplanation', () => ({
  explainIndoorRecommendations: vi.fn(),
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
  timezone: snapshot.timezone,
}
const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [{
    id: 'child',
    name: 'Child',
    ageGroup: 'Child under 5',
    healthConditions: ['asthma'],
    spendsOutdoors: true,
    outdoorMinutes: 45,
  }],
  routine: {
    commuteMode: 'car',
    commuteTime: '30 minutes',
    exercise: 'walking',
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
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPage(props: {
  snapshot?: typeof snapshot | null
  location?: typeof location | null
  profile?: FamilyProfile | null
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
} = {}) {
  return render(
    <AccessibilityProvider>
      <IndoorAirCoachPage
        snapshot={props.snapshot === undefined ? snapshot : props.snapshot}
        location={props.location === undefined ? location : props.location}
        profile={props.profile === undefined ? profile : props.profile}
        isLoading={props.isLoading ?? false}
        error={props.error ?? null}
        onRetry={props.onRetry ?? vi.fn()}
      />
    </AccessibilityProvider>,
  )
}

describe('IndoorAirCoachPage behavior', () => {
  it('renders loading, empty, retry, and stale-location states', () => {
    const loading = renderPage({ snapshot: null, isLoading: true })
    expect(screen.getByRole('status', { name: 'Loading indoor air context' })).toBeTruthy()
    loading.unmount()

    const retry = vi.fn()
    renderPage({ snapshot: null, location: null, error: 'Offline', onRetry: retry })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
    expect(screen.getByRole('heading', { name: 'Air-quality data could not be loaded' })).toBeTruthy()
    cleanup()

    renderPage({
      location: { ...location, latitude: 0 },
      isLoading: false,
    })
    expect(screen.getByText('Loading current and forecast air-quality context')).toBeTruthy()
    expect(screen.queryByText('Delhi, India')).toBeNull()
  })

  it('renders explanations on success and the service fallback message', async () => {
    renderPage()
    vi.mocked(explainIndoorRecommendations).mockImplementationOnce(
      async ({ recommendations }) => ({
        isFallback: false,
        explanations: [{
          id: recommendations[0]!.id,
          explanation: 'Additional safe context.',
        }],
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Explain my indoor plan' }))
    await waitFor(() => expect(explainIndoorRecommendations).toHaveBeenCalledOnce())
    expect(await screen.findByText('Additional safe context.')).toBeTruthy()

    vi.mocked(explainIndoorRecommendations).mockResolvedValueOnce({
      isFallback: true,
      explanations: [],
      message: 'Fallback is available.',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Explain my indoor plan' }))
    expect(await screen.findByText('Fallback is available.')).toBeTruthy()
  })

  it('keeps recommendations available when the explanation request fails', async () => {
    renderPage()
    vi.mocked(explainIndoorRecommendations).mockRejectedValueOnce(new Error('Network failed'))
    fireEvent.click(screen.getByRole('button', { name: 'Explain my indoor plan' }))
    expect(await screen.findByText(/Network failed Rule-based recommendations remain available/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Personalized indoor actions' })).toBeTruthy()
  })
})
