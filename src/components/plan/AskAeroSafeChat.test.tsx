// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import type { AirQualitySnapshot } from '../../types/airQuality'
import { ChatPanel } from './AskAeroSafeChat'

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'Asia/Kolkata',
  retrievedAt: '2025-01-01T12:00:00.000Z',
  pollutants: {
    pm2_5: { value: 92, unit: 'µg/m³' },
    pm10: { value: 100, unit: 'µg/m³' },
    nitrogenDioxide: { value: null, unit: 'µg/m³' },
    ozone: { value: null, unit: 'µg/m³' },
    carbonMonoxide: { value: null, unit: 'µg/m³' },
    sulphurDioxide: { value: null, unit: 'µg/m³' },
  },
  currentAqi: 180,
  category: 'Unhealthy',
  forecast: [],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ChatPanel', () => {
  it('renders the live-data context and sends a question on Enter', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          reply: 'Choose a lower-pollution time.',
          source: 'fallback',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    render(
      <AccessibilityProvider>
        <ChatPanel snapshot={snapshot} profile={null} plan={null} />
      </AccessibilityProvider>,
    )

    expect(screen.getByRole('log').textContent).toContain(
      'Ask about outdoor timing',
    )
    expect(screen.getByText(/Based on live data from/)).toBeTruthy()
    const input = screen.getByRole('textbox', {
      name: 'Ask AeroSafe a question',
    })
    fireEvent.change(input, { target: { value: 'Best time for a walk?' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false })

    await waitFor(() => {
      expect(screen.getByText('Choose a lower-pollution time.')).toBeTruthy()
    })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(screen.getByRole('log').textContent).toContain('Rule-based fallback')
  })

  it('keeps Shift+Enter available for multiline input', () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)

    render(
      <AccessibilityProvider>
        <ChatPanel snapshot={null} profile={null} plan={null} />
      </AccessibilityProvider>,
    )
    const input = screen.getByRole('textbox', {
      name: 'Ask AeroSafe a question',
    })

    expect(fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })).toBe(
      true,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
