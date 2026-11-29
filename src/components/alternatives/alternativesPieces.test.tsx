// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import { createDemoSnapshot } from '../../services/airQuality'
import type { FamilyProfile, HouseholdMember } from '../../types/profile'
import type { SustainablePlan } from '../../types/sustainableAlternatives'
import { assessFamilyRisk } from '../../utils/riskEngine'
import { createSustainablePlan } from '../../utils/sustainableAlternatives'
import {
  feasibilityText,
  formatForecastTime,
  impactText,
  optionalNumber,
  planContextKey,
  trendPoints,
} from './alternativesHelpers'
import { AlternativesPlanResults } from './AlternativesPlanResults'
import { AlternativesRoutineComparison } from './AlternativesRoutineComparison'

const snapshot = createDemoSnapshot({
  name: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
})
const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [{
    id: 'adult',
    name: 'Test adult',
    ageGroup: 'Adult 18–59',
    healthConditions: ['none'],
    spendsOutdoors: false,
    outdoorMinutes: 0,
  } satisfies HouseholdMember],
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
const risk = assessFamilyRisk(snapshot, profile)

afterEach(cleanup)

const plan = createSustainablePlan({
  snapshot,
  forecast: snapshot.forecast,
  profile: null,
  risk: null,
  routine: {
    roundTripDistanceKm: null,
    commuteOutdoorMinutes: null,
    separateErrandTripsToday: null,
    availableOptions: [],
  },
  planningTime: new Date('2026-11-29T10:00:00.000Z'),
})

describe('alternatives helpers', () => {
  it('parses only finite optional numbers', () => {
    expect(optionalNumber('')).toBeNull()
    expect(optionalNumber('   ')).toBeNull()
    expect(optionalNumber('12.5')).toBe(12.5)
    expect(optionalNumber('Infinity')).toBeNull()
    expect(optionalNumber('not a number')).toBeNull()
  })

  it('formats valid forecast times and preserves invalid input', () => {
    expect(formatForecastTime('2026-99-99T99:99', 'UTC', 'en')).toBe('2026-99-99T99:99')
    expect(formatForecastTime('2026-11-29T12:00', 'UTC', 'en')).toContain('(UTC)')
  })

  it('normalizes trend points and impact labels', () => {
    expect(trendPoints({ ...snapshot, forecast: snapshot.forecast.slice(0, 25) })).toHaveLength(24)
    expect(trendPoints({
      ...snapshot,
      forecast: snapshot.forecast.map((point) => ({
        ...point, pm2_5: null, usAqi: null, europeanAqi: null,
      })),
    })).toHaveLength(0)
    expect(feasibilityText('moderate')).toBe('moderate')
    expect(impactText('unsafe')).toBe('unsafe')
    expect(impactText('unknown')).toBe('unknown')
    expect(impactText('lower')).toBe('lower')
  })

  it('keys a plan to the relevant snapshot and recommendation context', () => {
    expect(planContextKey(snapshot, plan)).toBe(planContextKey(snapshot, plan))
    expect(planContextKey(snapshot, plan)).not.toBe(
      planContextKey({ ...snapshot, retrievedAt: 'later' }, plan),
    )
  })
})

describe('alternatives results', () => {
  const t = (text: string) => text

  it('renders the no-window, unavailable-impact and empty-explanation paths', () => {
    const noWindow: SustainablePlan = {
      ...plan,
      safeOutdoorWindow: null,
      estimatedImpact: { ...plan.estimatedImpact, estimatedCO2SavedKg: null },
      routineComparison: {
        ...plan.routineComparison,
        estimatedCO2SavedKg: null,
        recommendedOutdoorMinutes: null,
      },
    }
    render(
      <AccessibilityProvider>
        <AlternativesPlanResults
          plan={noWindow}
          snapshot={snapshot}
          profile={null}
          risk={null}
          t={t}
          locale="en"
          isExplaining={false}
          explanationMessage={null}
          explanations={{}}
          onExplain={vi.fn()}
        />
      </AccessibilityProvider>,
    )
    expect(screen.getByText(/No acceptable outdoor window was identified from live forecast data/)).toBeTruthy()
    expect(screen.getAllByText('Not estimated').length).toBeGreaterThan(0)
    expect(screen.getByText('AI explanation unavailable unless optional AI-sharing consent is enabled in your profile.')).toBeTruthy()
  })

  it('shows recommendations, explanations, unsafe conditions, and consented AI action', () => {
    const recommendation = plan.recommendations[0]!
    const poorSnapshot = {
      ...snapshot,
      currentAqi: 175,
      category: 'Unhealthy' as const,
      pollutants: {
        ...snapshot.pollutants,
        pm2_5: { value: 80, unit: 'µg/m³' },
      },
    }
    const unsafePlan: SustainablePlan = {
      ...plan,
      recommendations: [{
        ...recommendation,
        id: 'unsafe-test',
        exposureImpact: 'unsafe' as const,
      }],
      safeOutdoorWindow: {
        start: '2026-11-29T12:00',
        end: '2026-11-29T13:00',
        pm2_5: 10,
        aqi: 30,
        category: 'Good',
        isAcceptable: true as const,
        confidence: 'high',
        reason: 'Forecast period',
      },
    }
    const onExplain = vi.fn()
    render(
      <AccessibilityProvider>
        <AlternativesPlanResults
          plan={unsafePlan}
          snapshot={poorSnapshot}
          profile={profile}
          risk={risk}
          t={t}
          locale="en"
          isExplaining
          explanationMessage="Explanation status"
          explanations={{ 'unsafe-test': 'Extra context' }}
          onExplain={onExplain}
        />
      </AccessibilityProvider>,
    )
    expect(screen.getByText('Explanation status')).toBeTruthy()
    expect(screen.getByText('Extra context')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Explaining…' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getAllByText(/Outdoor walking, cycling, or exercise is not recommended by this plan/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Current conditions are poor/)).toBeTruthy()
    expect(screen.getByText('Current routine versus recommended routine')).toBeTruthy()
  })

  it('renders routine comparison defaults and supplied values', () => {
    render(
      <AccessibilityProvider>
        <AlternativesRoutineComparison plan={plan} t={t} />
      </AccessibilityProvider>,
    )
    expect(screen.getByText('Your before-and-after view')).toBeTruthy()
    expect(screen.getAllByText('Not provided').length).toBeGreaterThan(0)
    expect(screen.getByText(/CO₂ savings not estimated|Approx\./)).toBeTruthy()
  })
})
