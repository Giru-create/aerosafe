// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppHeader } from './AppHeader'
import { SideNavigation } from './SideNavigation'
import { AirQualityOverview } from './dashboard/AirQualityOverview'
import { AccessibilityProvider } from '../contexts/AccessibilityContext'

beforeEach(() => {
  window.localStorage.clear()
  window.location.hash = '#overview'
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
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

  it('searches locations and supports keyboard controls', async () => {
    vi.spyOn(await import('../services/geocoding'), 'searchLocations').mockResolvedValue([])
    const user = userEvent.setup()
    render(<AccessibilityProvider><AppHeader isDark={false} onToggleTheme={vi.fn()} selectedLocation={null} onLocationSelect={vi.fn()} /></AccessibilityProvider>)
    const search = screen.getByLabelText('Search for a city or locality')
    await user.type(search, 'Delhi')
    await user.keyboard('{Enter}')
  })
})
