// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import { createDemoSnapshot } from '../../services/airQuality'
import type { AQICategory } from '../../types/airQuality'
import { AirQualityOverview } from './AirQualityOverview'

afterEach(cleanup)

const snapshot = createDemoSnapshot({
  name: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
})

function renderOverview(
  props: Partial<Parameters<typeof AirQualityOverview>[0]> = {},
) {
  return render(
    <AccessibilityProvider>
      <AirQualityOverview
        snapshot={snapshot}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        hasLocation
        {...props}
      />
    </AccessibilityProvider>,
  )
}

describe('AirQualityOverview', () => {
  it('renders no-location, loading, and empty-data states', () => {
    const noLocation = renderOverview({ hasLocation: false })
    expect(screen.getByRole('heading', { name: 'Choose a location to see local air quality.' })).toBeTruthy()
    noLocation.unmount()
    const loading = renderOverview({ isLoading: true })
    expect(screen.getByRole('status', { name: 'Loading air-quality data' })).toBeTruthy()
    loading.unmount()
    const empty = renderOverview({ snapshot: null })
    expect(empty.container.firstChild).toBeNull()
  })

  it('offers retry for live errors and demo fallback data', () => {
    const retry = vi.fn()
    const liveError = renderOverview({
      snapshot: { ...snapshot, isDemoData: false },
      error: 'Unavailable',
      onRetry: retry,
    })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
    expect(screen.getByRole('alert').textContent).toContain('Live air-quality data could not be retrieved.')
    liveError.unmount()

    renderOverview({ snapshot: { ...snapshot, isDemoData: true }, error: 'Offline' })
    expect(screen.getByRole('alert').textContent).toContain('Showing demo data')
    expect(screen.getByText('Offline')).toBeTruthy()
  })

  it('covers AQI category, weather-code, missing-reading, and forecast-empty paths', () => {
    const categories: AQICategory[] = [
      'Good',
      'Moderate',
      'Unhealthy for Sensitive Groups',
      'Unhealthy',
      'Very Unhealthy',
      'Hazardous',
    ]
    for (const [index, category] of categories.entries()) {
      const { unmount } = renderOverview({
        snapshot: {
          ...snapshot,
          category,
          currentAqi: index === 0 ? null : index * 50,
          forecast: [],
          weather: {
            temperature: index % 2 === 0 ? null : 22,
            relativeHumidity: null,
            windSpeed: index === 1 ? 3 : null,
            weatherCode: [null, 0, 3, 45, 60, 75, 90, 100][index] ?? null,
          },
          pollutants: {
            ...snapshot.pollutants,
            pm2_5: { value: null, unit: 'µg/m³' },
          },
        },
      })
      expect(screen.getByText(category)).toBeTruthy()
      expect(screen.getByText('Hourly PM2.5 values are not available.')).toBeTruthy()
      unmount()
    }
  })
})
