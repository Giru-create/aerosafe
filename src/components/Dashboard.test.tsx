// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessibilityProvider } from '../contexts/AccessibilityContext'
import { createDemoSnapshot } from '../services/airQuality'
import type { GeoLocation } from '../types/airQuality'
import { Dashboard } from './Dashboard'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
})

describe('Dashboard', () => {
  it('uses the supplied snapshot without starting a duplicate provider request', () => {
    const location: GeoLocation = {
      name: 'Delhi',
      latitude: 28.6,
      longitude: 77.2,
      country: 'India',
    }
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    render(
      <AccessibilityProvider>
        <Dashboard
          assessment={null}
          error={null}
          isLoading={false}
          location={location}
          onRetry={() => undefined}
          profileExists={false}
          snapshot={createDemoSnapshot(location)}
        />
      </AccessibilityProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Delhi, India' })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
