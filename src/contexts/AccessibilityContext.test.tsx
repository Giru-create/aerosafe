// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AccessibilitySettingsPanel } from '../components/AccessibilitySettingsPanel'
import { en, hi } from '../i18n/messages'
import { AccessibilityProvider, useAccessibility } from './AccessibilityContext'

function Probe() {
  const { settings, t } = useAccessibility()
  return (
    <>
      <p>{t('Daily Smog Plan')}</p>
      <output data-testid="settings">{JSON.stringify(settings)}</output>
      <AccessibilitySettingsPanel />
    </>
  )
}

function renderProbe() {
  return render(
    <AccessibilityProvider>
      <Probe />
    </AccessibilityProvider>,
  )
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.lang = 'en'
  delete document.documentElement.dataset.textSize
  delete document.documentElement.dataset.highContrast
  delete document.documentElement.dataset.simpleLanguage
  delete document.documentElement.dataset.reduceMotion
})

describe('accessibility settings', () => {
  it('persists validated settings in localStorage', async () => {
    const { unmount } = renderProbe()
    fireEvent.change(screen.getByRole('combobox', { name: 'Text size' }), {
      target: { value: 'large' },
    })

    await waitFor(() => {
      expect(document.documentElement.dataset.textSize).toBe('large')
    })
    const saved = JSON.parse(
      window.localStorage.getItem('aerosafe.accessibility-settings.v1') ?? '{}',
    ) as {
      textSize?: string
    }
    expect(saved.textSize).toBe('large')

    unmount()
    renderProbe()
    expect(screen.getByTestId('settings').textContent).toContain(
      '"textSize":"large"',
    )
  })

  it('falls back to system-safe defaults when storage is invalid', () => {
    window.localStorage.setItem('aerosafe.accessibility-settings.v1', '{broken')
    renderProbe()

    expect(screen.getByTestId('settings').textContent).toContain(
      '"textSize":"normal"',
    )
    expect(
      (screen.getByRole('combobox', { name: 'Text size' }) as HTMLSelectElement)
        .value,
    ).toBe('normal')
  })

  it('changes app language and document lang from the settings panel', async () => {
    renderProbe()
    expect(screen.getByText('Daily Smog Plan')).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), {
      target: { value: 'Hindi' },
    })

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('hi')
      expect(screen.getByText(hi['Daily Smog Plan'])).toBeTruthy()
    })
  })

  it('exposes keyboard-focusable native disclosure and labelled controls', () => {
    renderProbe()
    const summary = screen.getByLabelText('Open accessibility settings')
    expect(summary.tabIndex).toBe(0)
    expect(screen.getByRole('checkbox', { name: 'High contrast' })).toBeTruthy()
    expect(
      screen.getByRole('checkbox', { name: 'Simple language' }),
    ).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Reduce motion' })).toBeTruthy()
  })

  it('keeps English and Hindi message catalogs in parity', () => {
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort())
  })
})
