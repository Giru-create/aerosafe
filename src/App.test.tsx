// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { AccessibilityProvider } from './contexts/AccessibilityContext'

beforeEach(() => {
  window.localStorage.clear()
  window.location.hash = '#overview'
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubGlobal('scrollTo', vi.fn())
})

describe('App shell', () => {
  it('renders the overview and theme/navigation controls', () => {
    render(<AccessibilityProvider><App /></AccessibilityProvider>)
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeTruthy()
    expect(screen.getByText('Local air outlook')).toBeTruthy()
  })
})
