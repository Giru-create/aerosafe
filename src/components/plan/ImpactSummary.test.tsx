// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import type { AirQualitySnapshot, ForecastPoint } from '../../types/airQuality'
import type { FamilyProfile } from '../../types/profile'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { ImpactSummary } from './ImpactSummary'

function forecastPoint(time: string, pm2_5: number): ForecastPoint {
  return {
    time,
    pm2_5,
    pm10: null,
    nitrogenDioxide: null,
    ozone: null,
    carbonMonoxide: null,
    sulphurDioxide: null,
    europeanAqi: null,
    usAqi: null,
    temperature: null,
    relativeHumidity: null,
    windSpeed: null,
    weatherCode: null,
  }
}

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'Asia/Kolkata',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 30, unit: 'µg/m³' },
    pm10: { value: null, unit: 'µg/m³' },
    nitrogenDioxide: { value: null, unit: 'µg/m³' },
    ozone: { value: null, unit: 'µg/m³' },
    carbonMonoxide: { value: null, unit: 'µg/m³' },
    sulphurDioxide: { value: null, unit: 'µg/m³' },
  },
  currentAqi: 50,
  category: 'Good',
  forecast: [
    forecastPoint('2026-11-29T13:00', 92),
    forecastPoint('2026-11-29T19:00', 185),
  ],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [],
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
  preferences: { language: 'English', alternatives: [] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

const planItems: DailyPlan['dailySchedule'] = [
  {
    time: '7 PM',
    activity: 'Jog',
    recommendedAction: 'Move the jog to 1 PM.',
    reason: 'The supplied forecast has lower PM2.5 at 1 PM.',
    estimatedImpact: 'Recomputed by the impact model.',
    confidence: 'medium',
    category: 'exercise',
  },
]

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('ImpactSummary', () => {
  it('recomputes the jog estimate and displays PM2.5, CO2, and limitations accessibly', async () => {
    const { container } = render(
      <AccessibilityProvider>
        <main>
          <ImpactSummary
            items={planItems}
            profile={profile}
            snapshot={snapshot}
          />
        </main>
      </AccessibilityProvider>,
    )

    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(screen.getByText('Add details to quantify your plan'))
    fireEvent.change(screen.getByLabelText('Current activity time'), {
      target: { value: '2026-11-29T19:00' },
    })
    fireEvent.change(screen.getByLabelText('Recommended activity time'), {
      target: { value: '2026-11-29T13:00' },
    })
    fireEvent.change(screen.getByLabelText('Current outdoor minutes'), {
      target: { value: '30' },
    })
    fireEvent.change(screen.getByLabelText('Planned outdoor minutes'), {
      target: { value: '30' },
    })
    fireEvent.change(screen.getByLabelText('Activity intensity'), {
      target: { value: 'jogging' },
    })

    expect(screen.getByText('about 50.27% lower')).toBeTruthy()
    expect(
      screen.getByText(/Baseline-time forecast PM2.5: 185.0 µg\/m³/),
    ).toBeTruthy()
    expect(
      screen.getByText(/Planned-time forecast PM2.5: 92.0 µg\/m³/),
    ).toBeTruthy()
    expect(
      screen.getByText(/Estimates for awareness, not medical advice/),
    ).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Total trip distance (km)'), {
      target: { value: '20' },
    })
    fireEvent.change(screen.getByLabelText('Planned travel mode'), {
      target: { value: 'bus' },
    })
    const co2Summary = screen.getByRole('heading', {
      name: 'Approximate CO₂e saved',
    }).parentElement
    if (!co2Summary) throw new Error('CO₂ summary container is missing')
    expect(within(co2Summary).getByText('about 2.06 kg CO₂e')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Mask type (optional)'), {
      target: { value: 'N95' },
    })
    expect(screen.getByText(/Mask filter reference: 0–95%/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Current outdoor minutes'), {
      target: { value: '-1' },
    })
    expect(screen.getByRole('alert').textContent).toContain(
      'Use non-negative numbers',
    )
  })
})
