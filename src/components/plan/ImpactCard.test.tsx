import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ImpactCard } from './ImpactCard'

describe('ImpactCard', () => {
  it('renders the change, supplied PM2.5 context, estimate limitation, and confidence badge', () => {
    const markup = renderToStaticMarkup(
      <ImpactCard
        confidence="forecast"
        estimatedBenefit="about 50% lower modelled exposure proxy"
        language="English"
        limitation="Does not estimate personal inhaled dose."
        recommendedChange="Move the jog to 1 PM."
        why="PM2.5 is 185 µg/m³ at 7 PM and 92 µg/m³ at 1 PM."
      />,
    )

    expect(markup).toContain('Move the jog to 1 PM.')
    expect(markup).toContain('185 µg/m³')
    expect(markup).toContain('92 µg/m³')
    expect(markup).toContain('about 50% lower')
    expect(markup).toContain('Forecast data')
  })
})
