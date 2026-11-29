// @vitest-environment jsdom
import { render, screen, cleanup } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { IndoorActions } from './IndoorActions'
import { SustainableAlternatives } from './SustainableAlternatives'
import { PlanTimeline } from './PlanTimeline'

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India', timezone: 'UTC', retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: { pm2_5: { value: 30, unit: 'µg/m³' }, pm10: { value: null, unit: 'µg/m³' }, nitrogenDioxide: { value: null, unit: 'µg/m³' }, ozone: { value: null, unit: 'µg/m³' }, carbonMonoxide: { value: null, unit: 'µg/m³' }, sulphurDioxide: { value: null, unit: 'µg/m³' } },
  currentAqi: 100, category: 'Moderate', forecast: [], trend: 'stable', bestOutdoorWindow: null, worstOutdoorWindow: null, dataSource: 'Open-Meteo', isDemoData: false,
}

describe('daily plan pieces', () => {
  it('shows empty indoor and sustainable states', () => {
    render(<AccessibilityProvider><IndoorActions items={[]} /><SustainableAlternatives items={[]} /></AccessibilityProvider>)
    expect(screen.getByText(/No specific indoor actions/)).toBeTruthy()
    expect(screen.getByText(/No sustainable alternative/)).toBeTruthy()
  })

  it('shows timeline items and empty fallback', async () => {
    const item: DailyPlan['dailySchedule'][number] = {
      time: '08:00', activity: 'Commute', recommendedAction: 'Use public transport', reason: 'Lower exposure', estimatedImpact: 'Benefit', confidence: 'medium', category: 'commute',
      impact: { exposureReduction: { value: 20, confidence: 'general', limitation: 'Estimate' } },
    } as DailyPlan['dailySchedule'][number]
    const user = userEvent.setup()
    const { rerender } = render(<AccessibilityProvider><PlanTimeline items={[item]} snapshot={snapshot} language="English" /></AccessibilityProvider>)
    expect(screen.getByText('Commute')).toBeTruthy()
    await user.keyboard('{Tab}')
    rerender(<AccessibilityProvider><PlanTimeline items={[]} snapshot={snapshot} language="Hindi" /></AccessibilityProvider>)
    expect(screen.getByText(/समय-सारणी उपलब्ध नहीं/)).toBeTruthy()
  })

  it('renders CO2 and exposure impact directions in English and Hindi, plus demo and missing pollutant states', () => {
    const items: DailyPlan['dailySchedule'] = [
      {
        time: '08:00',
        activity: 'Jogging',
        recommendedAction: 'Postpone',
        reason: 'High pollution',
        estimatedImpact: 'Negative',
        confidence: 'high',
        category: 'exercise',
        impact: { exposureReduction: { value: -12.5, confidence: 'general', limitation: 'Limitation' } },
      },
      {
        time: '12:00',
        activity: 'Errand',
        recommendedAction: 'Carpool',
        reason: 'Less emissions',
        estimatedImpact: 'Save CO2',
        confidence: 'medium',
        category: 'commute',
        impact: { co2Savings: { value: 1.5, confidence: 'general', limitation: 'Limitation' } },
      },
      {
        time: '16:00',
        activity: 'Delivery',
        recommendedAction: 'Truck',
        reason: 'More emissions',
        estimatedImpact: 'CO2 increase',
        confidence: 'low',
        category: 'commute',
        impact: { co2Savings: { value: -0.8, confidence: 'general', limitation: 'Limitation' } },
      },
      {
        time: '20:00',
        activity: 'Rest',
        recommendedAction: 'Relax',
        reason: 'Home time',
        estimatedImpact: 'None',
        confidence: 'low',
        category: 'indoor',
      },
    ]

    const demoMissingSnapshot: AirQualitySnapshot = {
      ...snapshot,
      isDemoData: true,
      pollutants: { ...snapshot.pollutants, pm2_5: { value: null, unit: 'µg/m³' } },
      forecast: [{ time: '2026-11-29T10:00', pm2_5: 25, pm10: null, nitrogenDioxide: null, ozone: null, carbonMonoxide: null, sulphurDioxide: null, europeanAqi: null, usAqi: null, temperature: null, relativeHumidity: null, windSpeed: null, weatherCode: null }],
    }

    const { rerender } = render(
      <AccessibilityProvider>
        <PlanTimeline items={items} snapshot={demoMissingSnapshot} language="English" />
      </AccessibilityProvider>,
    )
    expect(screen.getByText(/higher modelled exposure/)).toBeTruthy()
    expect(screen.getByText(/saved/)).toBeTruthy()
    expect(screen.getByText(/estimated increase/)).toBeTruthy()
    const matches = screen.getAllByText(/No numeric estimate/);
expect(matches).toHaveLength(2);
    // Updated to count all demo-data strings
const demoTextsEn = screen.getAllByText(/demo data, not live/);
expect(demoTextsEn).toHaveLength(4);
// Updated Hindi version similarly
const demoTextsHi = screen.getAllByText(/डेमो डेटा/);
expect(demoTextsHi).toHaveLength(4);

    // Rerender in Hindi
    rerender(
      <AccessibilityProvider>
        <PlanTimeline items={items} snapshot={demoMissingSnapshot} language="Hindi" />
      </AccessibilityProvider>,
    )
    expect(screen.getByText(/अधिक मॉडल किया गया संपर्क/)).toBeTruthy()
    expect(screen.getByText(/बचत/)).toBeTruthy()
    expect(screen.getByText(/अनुमानित वृद्धि/)).toBeTruthy()
    expect(screen.getByText(/डेमो डेटा/)).toBeTruthy()
  })

  it('renders non-empty indoor actions and sustainable alternatives', () => {
    const indoorItem = {
      action: 'Turn on HEPA purifier',
      whenToDoIt: '08:00',
      whyItHelps: 'Reduces particles',
      effectiveness: 'high' as const,
      costTier: 'free' as const,
      evidenceNote: 'Guidance only',
    };
    const altItem = {
      alternative: 'Metro commute',
      feasibility: 'easy' as const,
      estimatedBenefit: 'Reduced emissions',
      tradeoffs: 'Crowded',
      bestTimeWindow: '09:00',
    };
    render(
      <AccessibilityProvider>
        <IndoorActions items={[indoorItem]} />
        <SustainableAlternatives items={[altItem]} />
      </AccessibilityProvider>,
    )
    expect(screen.getByText('Run Purifier')).toBeTruthy()
    expect(screen.getByText('Metro commute')).toBeTruthy()
  })
})
