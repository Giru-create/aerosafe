import type { AirQualitySnapshot } from '../../types/airQuality'
import type {
  Feasibility,
  ImpactDirection,
  SustainablePlan,
} from '../../types/sustainableAlternatives'

export function optionalNumber(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatForecastTime(
  value: string,
  timezone: string,
  locale: string,
): string {
  const date = new Date(`${value}:00Z`)
  if (!Number.isFinite(date.getTime())) return value
  return (
    new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'UTC',
    }).format(date) + ` (${timezone})`
  )
}

export function feasibilityText(value: Feasibility): string {
  return value
}

export function impactText(value: ImpactDirection | 'unsafe'): string {
  if (value === 'lower' || value === 'higher' || value === 'similar') return value
  return value === 'unsafe' ? 'unsafe' : 'unknown'
}

export function trendPoints(
  snapshot: AirQualitySnapshot,
): AirQualitySnapshot['forecast'] {
  return snapshot.forecast
    .slice(0, 24)
    .filter(
      (point) =>
        point.pm2_5 !== null ||
        point.usAqi !== null ||
        point.europeanAqi !== null,
    )
}

export function planContextKey(
  snapshot: AirQualitySnapshot,
  plan: SustainablePlan,
): string {
  return `${snapshot.retrievedAt}:${plan.confidenceScore}:${JSON.stringify(plan.routineComparison)}:${JSON.stringify(plan.recommendations)}`
}
