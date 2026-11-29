import { renderToStaticMarkup as renderStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot, ForecastPoint } from '../../types/airQuality'
import type {
  FamilyProfile,
  HouseholdMember,
  RiskAssessment,
} from '../../types/profile'
import { assessFamilyRisk } from '../../utils/riskEngine'
import { SustainableAlternativesPage } from './SustainableAlternativesPage'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'

function renderToStaticMarkup(node: ReactNode): string {
  return renderStaticMarkup(
    <AccessibilityProvider>{node}</AccessibilityProvider>,
  )
}

const member: HouseholdMember = {
  id: 'm1',
  name: 'Private profile name',
  ageGroup: 'Adult 18–59',
  healthConditions: ['none'],
  spendsOutdoors: false,
  outdoorMinutes: 20,
}

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [member],
  routine: {
    commuteMode: 'car',
    commuteTime: '30 minutes',
    exercise: 'none',
    usualActivityTime: 'Morning',
    schoolOrOfficeTiming: '',
  },
  home: {
    purifierAvailable: 'no',
    purifierLocation: 'none',
    cookingFuel: 'LPG',
    kitchenExhaust: 'yes',
    ventilation: 'limited ventilation',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['none'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

const forecastPoint: ForecastPoint = {
  time: '2026-11-29T12:00',
  pm2_5: 12,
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
}

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'UTC',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 18, unit: 'µg/m³' },
    pm10: { value: 25, unit: 'µg/m³' },
    nitrogenDioxide: { value: null, unit: 'µg/m³' },
    ozone: { value: null, unit: 'µg/m³' },
    carbonMonoxide: { value: null, unit: 'µg/m³' },
    sulphurDioxide: { value: null, unit: 'µg/m³' },
  },
  currentAqi: 40,
  category: 'Good',
  forecast: [forecastPoint],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

const location = {
  name: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'UTC',
}

describe('SustainableAlternativesPage', () => {
  it('renders the planner flow, live context, privacy note, and disclaimer', () => {
    const risk: RiskAssessment = assessFamilyRisk(snapshot, profile)
    const html = renderToStaticMarkup(
      <SustainableAlternativesPage
        error={null}
        isLoading={false}
        location={location}
        onRetry={() => undefined}
        profile={profile}
        risk={risk}
        snapshot={snapshot}
      />,
    )
    expect(html).toContain('Sustainable Alternatives')
    expect(html).toContain('Plan my low-emission day')
    expect(html).toContain('Round-trip commute distance')
    expect(html).toContain('Which options are available to you today?')
    expect(html).not.toContain('Current routine versus recommended routine')
    expect(html).toContain('not medical advice')
    expect(html).toContain('not saved')
    expect(html).not.toContain('Private profile name')
  })

  it('offers retry and demo-data labeling when only fallback data is available', () => {
    const demo = { ...snapshot, isDemoData: true }
    const html = renderToStaticMarkup(
      <SustainableAlternativesPage
        error="Provider unavailable"
        isLoading={false}
        location={location}
        onRetry={() => undefined}
        profile={profile}
        risk={null}
        snapshot={demo}
      />,
    )
    expect(html).toContain('Demo data')
    expect(html).toContain('Retry live data')
  })

  it('renders a useful empty state without a selected location', () => {
    const html = renderToStaticMarkup(
      <SustainableAlternativesPage
        error={null}
        isLoading={false}
        location={null}
        onRetry={() => undefined}
        profile={null}
        risk={null}
        snapshot={null}
      />,
    )
    expect(html).toContain('Choose a location to get started')
    expect(html).toContain('will not recommend outdoor walking')
  })

  it('renders loading, error-without-snapshot, and error-with-live-data states', () => {
    // 1) Loading without snapshot
    const loadingHtml = renderToStaticMarkup(
      <SustainableAlternativesPage
        error={null}
        isLoading={true}
        location={location}
        onRetry={() => undefined}
        profile={null}
        risk={null}
        snapshot={null}
      />,
    )
    expect(loadingHtml).toContain('Loading air-quality context')

    // 2) Error without snapshot
    const errorNoSnapHtml = renderToStaticMarkup(
      <SustainableAlternativesPage
        error="Network error"
        isLoading={false}
        location={location}
        onRetry={() => undefined}
        profile={null}
        risk={null}
        snapshot={null}
      />,
    )
    expect(errorNoSnapHtml).toContain('Air-quality data could not be loaded')
    expect(errorNoSnapHtml).toContain('Retry')

    // 3) Error with live snapshot
    const errorWithSnapHtml = renderToStaticMarkup(
      <SustainableAlternativesPage
        error="Stale data"
        isLoading={false}
        location={location}
        onRetry={() => undefined}
        profile={null}
        risk={null}
        snapshot={snapshot}
      />,
    )
    expect(errorWithSnapHtml).toContain('Live air-quality data could not be retrieved.')
    expect(errorWithSnapHtml).toContain('Retry live data')
  })
})
