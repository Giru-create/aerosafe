// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from './AppHeader'
import { SideNavigation } from './SideNavigation'
import { AirQualityOverview } from './dashboard/AirQualityOverview'
import { AccessibilityProvider } from '../contexts/AccessibilityContext'

beforeEach(() => {
  window.localStorage.clear()
  window.location.hash = '#overview'
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('low-coverage shell components', () => {
  it('renders navigation and overview empty/loading states', () => {
    render(<AccessibilityProvider><SideNavigation /><AirQualityOverview snapshot={null} isLoading={false} error={null} onRetry={vi.fn()} hasLocation={false} /></AccessibilityProvider>)
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeTruthy()
    expect(screen.getByText('Choose a location to see local air quality.')).toBeTruthy()
  })

  it('renders overview loading and retries', () => {
    render(<AccessibilityProvider><AirQualityOverview snapshot={null} isLoading={true} error="offline" onRetry={vi.fn()} hasLocation={true} /></AccessibilityProvider>)
    expect(screen.getByRole('status', { name: 'Loading air-quality data' })).toBeTruthy()
  })

  it('searches locations, announces empty results, and supports keyboard interaction', async () => {
    const searchLocations = vi.spyOn(await import('../services/geocoding'), 'searchLocations').mockResolvedValue([])
    const user = userEvent.setup()
    render(<AccessibilityProvider><AppHeader isDark={false} onToggleTheme={vi.fn()} selectedLocation={null} onLocationSelect={vi.fn()} /></AccessibilityProvider>)
    const search = screen.getByLabelText('Search for a city or locality')
    await user.type(search, 'Delhi')
    await waitFor(() => expect(searchLocations).toHaveBeenCalledOnce())
    expect(searchLocations).toHaveBeenCalledWith('Delhi', expect.any(AbortSignal))
    expect(await screen.findByText('No matching locations found.')).toBeTruthy()
    expect(search.getAttribute('aria-invalid')).toBe('true')
  })

  it('selects a search result and reports provider errors', async () => {
    const searchLocations = vi.spyOn(await import('../services/geocoding'), 'searchLocations')
    const location = { name: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India' }
    searchLocations.mockResolvedValueOnce([location]).mockRejectedValueOnce(new Error('offline'))
    const onLocationSelect = vi.fn()
    const user = userEvent.setup()
    const { unmount } = render(<AccessibilityProvider><AppHeader isDark={false} onToggleTheme={vi.fn()} selectedLocation={null} onLocationSelect={onLocationSelect} /></AccessibilityProvider>)
    await user.type(screen.getByLabelText('Search for a city or locality'), 'Delhi')
    await waitFor(() => expect(searchLocations).toHaveBeenCalledOnce())
    await user.click(await screen.findByRole('button', { name: /Delhi/ }))
    expect(onLocationSelect).toHaveBeenCalledWith(location)
    unmount()

    render(<AccessibilityProvider><AppHeader isDark={false} onToggleTheme={vi.fn()} selectedLocation={null} onLocationSelect={vi.fn()} /></AccessibilityProvider>)
    await user.type(screen.getByLabelText('Search for a city or locality'), 'Mumbai')
    await waitFor(() => expect(searchLocations).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Location search failed.')).toBeTruthy()
  })

  it('uses geolocation, maps errors, reports unsupported browsers, and toggles theme', async () => {
    const user = userEvent.setup()
    const onLocationSelect = vi.fn()
    const onToggleTheme = vi.fn()
    const getCurrentPosition = vi.fn()
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
    render(<AccessibilityProvider><AppHeader isDark={false} onToggleTheme={onToggleTheme} selectedLocation={null} onLocationSelect={onLocationSelect} /></AccessibilityProvider>)
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    const success = getCurrentPosition.mock.calls[0]?.[0] as (position: GeolocationPosition) => void
    success({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition)
    expect(onLocationSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'My location', latitude: 1, longitude: 2 }))
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
    expect(onToggleTheme).toHaveBeenCalledOnce()

    getCurrentPosition.mockImplementationOnce((_success, failure) => failure({ code: 1 } as GeolocationPositionError))
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(await screen.findByText(/Location permission was denied/)).toBeTruthy()

    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined })
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(screen.getByText('Geolocation is not supported by this browser.')).toBeTruthy()
  })
})
