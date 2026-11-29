import { renderToStaticMarkup as renderStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot, ForecastPoint } from '../../types/airQuality'
import type { FamilyProfile, HouseholdMember } from '../../types/profile'
import { IndoorAirCoachPage } from './IndoorAirCoachPage'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'

function renderToStaticMarkup(node: ReactNode): string {
  return renderStaticMarkup(
    <AccessibilityProvider>{node}</AccessibilityProvider>,
  )
}

const householdMember: HouseholdMember = {
  id: 'm1',
  name: 'Local-only name',
  ageGroup: 'Child under 5',
  healthConditions: ['asthma'],
  spendsOutdoors: false,
  outdoorMinutes: 20,
}

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [householdMember],
  routine: {
    commuteMode: 'car',
    commuteTime: '30 minutes',
    exercise: 'none',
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
  updatedAt: new Date().toISOString(),
}

const forecastPoint = (time: string, pm25: number): ForecastPoint => ({
  time,
  pm2_5: pm25,
  pm10: null,
  nitrogenDioxide: null,
  ozone: null,
  carbonMonoxide: null,
  sulphurDioxide: null,
  europeanAqi: null,
  usAqi: 40,
  temperature: null,
  relativeHumidity: null,
  windSpeed: null,
  weatherCode: null,
})

function createSnapshot(isDemoData = false): AirQualitySnapshot {
  const now = new Date()
  now.setMinutes(0, 0, 0)
  const start = now.toISOString().slice(0, 16)
  const next = new Date(now.getTime() + 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
  return {
    locationName: 'Delhi',
    latitude: 28.6,
    longitude: 77.2,
    country: 'India',
    timezone: 'UTC',
    retrievedAt: now.toISOString(),
    pollutants: {
      pm2_5: { value: 18, unit: 'µg/m³' },
      pm10: { value: 25, unit: 'µg/m³' },
      nitrogenDioxide: { value: 10, unit: 'µg/m³' },
      ozone: { value: 20, unit: 'µg/m³' },
      carbonMonoxide: { value: 300, unit: 'µg/m³' },
      sulphurDioxide: { value: 5, unit: 'µg/m³' },
    },
    currentAqi: 40,
    category: 'Good',
    forecast: [forecastPoint(start, 18), forecastPoint(next, 12)],
    trend: 'improving',
    bestOutdoorWindow: null,
    worstOutdoorWindow: null,
    dataSource: 'Open-Meteo',
    isDemoData,
  }
}

describe('IndoorAirCoachPage', () => {
  it('renders location context, household actions, checklist, and the health disclaimer', () => {
    const snapshot = createSnapshot()
    const html = renderToStaticMarkup(
      <IndoorAirCoachPage
        error={null}
        isLoading={false}
        location={{
          name: 'Delhi',
          latitude: 28.6,
          longitude: 77.2,
          country: 'India',
          timezone: 'UTC',
        }}
        onRetry={() => undefined}
        profile={profile}
        snapshot={snapshot}
      />,
    )

    expect(html).toContain('Indoor Air Coach')
    expect(html).toContain('Delhi')
    expect(html).toContain('PM2.5')
    expect(html).toContain('Best available ventilation window')
    expect(html).toContain('Daily indoor checklist')
    expect(html).toContain('Child under 5')
    expect(html).toContain('not medical advice')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('AI sharing is off')
    expect(html).not.toContain('Explain my indoor plan')
  })

  it('clearly labels demo air data and exposes retry when the provider failed', () => {
    const snapshot = createSnapshot(true)
    const html = renderToStaticMarkup(
      <IndoorAirCoachPage
        error="Live air-quality data is unavailable."
        isLoading={false}
        location={{
          name: 'Delhi',
          latitude: 28.6,
          longitude: 77.2,
          country: 'India',
          timezone: 'UTC',
        }}
        onRetry={() => undefined}
        profile={profile}
        snapshot={snapshot}
      />,
    )

    expect(html).toContain('Demo data')
    expect(html).toContain('Retry live data')
    expect(html).toContain('demo data')
  })

  it('provides an accessible empty state when no location has been selected', () => {
    const html = renderToStaticMarkup(
      <IndoorAirCoachPage
        error={null}
        isLoading={false}
        location={null}
        onRetry={() => undefined}
        profile={profile}
        snapshot={null}
      />,
    )

    expect(html).toContain('Choose a location to get started')
    expect(html).toContain('location search above')
  })

  it('does not present a previous location snapshot as current while a new location loads', () => {
    const snapshot = createSnapshot()
    const html = renderToStaticMarkup(
      <IndoorAirCoachPage
        error={null}
        isLoading={false}
        location={{
          name: 'Mumbai',
          latitude: 19.1,
          longitude: 72.9,
          country: 'India',
          timezone: 'UTC',
        }}
        onRetry={() => undefined}
        profile={profile}
        snapshot={snapshot}
      />,
    )

    expect(html).toContain('Loading current and forecast air-quality context')
    expect(html).not.toContain('Delhi, India')
  })

  it('offers Gemini explanations only after the profile sharing choice is enabled', () => {
    const snapshot = createSnapshot()
    const html = renderToStaticMarkup(
      <IndoorAirCoachPage
        error={null}
        isLoading={false}
        location={null}
        onRetry={() => undefined}
        profile={{ ...profile, aiDataSharingAcknowledged: true }}
        snapshot={snapshot}
      />,
    )

    expect(html).toContain('Explain my indoor plan')
    expect(html).toContain('Optional Gemini explanations')
  })
})
