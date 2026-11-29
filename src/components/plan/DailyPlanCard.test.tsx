import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { DailyPlanCard } from './DailyPlanCard'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'Asia/Kolkata',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 30, unit: 'µg/m³' },
    pm10: { value: 40, unit: 'µg/m³' },
    nitrogenDioxide: { value: 20, unit: 'µg/m³' },
    ozone: { value: 30, unit: 'µg/m³' },
    carbonMonoxide: { value: 300, unit: 'µg/m³' },
    sulphurDioxide: { value: 5, unit: 'µg/m³' },
  },
  currentAqi: 50,
  category: 'Good',
  forecast: [],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

const plan: DailyPlan = {
  riskLevel: 'moderate',
  headline: 'Keep outdoor time flexible.',
  planGeneratedAt: '2026-11-29T10:00:00.000Z',
  dataSource: ['live', 'forecast', 'user-profile'],
  dailySchedule: [
    {
      time: '6 PM',
      activity: 'Exercise',
      recommendedAction: 'Move walking to a lower forecast window.',
      reason: 'The forecast indicates lower PM2.5 earlier.',
      estimatedImpact: 'May reduce exposure during the activity.',
      confidence: 'medium',
      category: 'exercise',
    },
  ],
  indoorActions: [],
  sustainableAlternatives: [],
  healthWarnings: ['Follow local official advisories.'],
  dataLimitations: ['Forecasts can change.'],
  confidenceScore: 70,
  isFallback: false,
}

describe('DailyPlanCard', () => {
  it('clearly labels AI-generated and fallback plans', () => {
    const render = (isFallback: boolean) =>
      renderToStaticMarkup(
        <AccessibilityProvider>
          <DailyPlanCard
            copied={false}
            language="English"
            onCopy={() => undefined}
            onRegenerate={() => undefined}
            plan={{ ...plan, isFallback }}
            snapshot={snapshot}
          />
        </AccessibilityProvider>,
      )
    expect(render(false)).toContain('AI-generated plan')
    expect(render(true)).toContain('Rule-based fallback plan')
  })
})
