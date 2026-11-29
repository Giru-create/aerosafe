// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AccessibilityProvider } from './contexts/AccessibilityContext'

beforeEach(() => {
  window.localStorage.clear()
  window.location.hash = '#overview'
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => { window.localStorage.clear(); vi.restoreAllMocks() })

describe('App shell', () => {
  it('renders the overview and theme/navigation controls', () => {
    render(<AccessibilityProvider><App /></AccessibilityProvider>)
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeTruthy()
    expect(screen.getByText('Local air outlook')).toBeTruthy()
  })

  it('navigates through lazy pages and focuses each route main landmark', async () => {
    const user = userEvent.setup()
    render(<AccessibilityProvider><App /></AccessibilityProvider>)
    const navigation = screen.getAllByRole('navigation', { name: 'Main navigation' })[0]!
    const profileLink = navigation.querySelector<HTMLAnchorElement>('a[href="#family-profile"]')!
    await user.click(profileLink)
    expect(await screen.findByRole('heading', { name: 'Personal protection setup' })).toBeTruthy()
    expect(document.activeElement).toBe(document.querySelector('main[data-page-route="family-profile"]'))

    await user.click(navigation.querySelector<HTMLAnchorElement>('a[href="#daily-plan"]')!)
    expect(await screen.findByText(/Choose a location first/)).toBeTruthy()
    await user.click(navigation.querySelector<HTMLAnchorElement>('a[href="#indoor-air"]')!)
    expect(await screen.findByText(/Choose a location to get started/)).toBeTruthy()
    await user.click(navigation.querySelector<HTMLAnchorElement>('a[href="#alternatives"]')!)
    expect(await screen.findByRole('heading', { name: 'Sustainable Alternatives' })).toBeTruthy()
  })
})
