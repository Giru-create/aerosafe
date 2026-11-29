// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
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
})
