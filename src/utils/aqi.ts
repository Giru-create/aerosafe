import type {
  AQICategory,
  ForecastPoint,
  OutdoorWindow,
} from '../types/airQuality'

export function getAQICategory(
  value: number | null,
  index: 'us' | 'european' = 'us',
): AQICategory {
  if (value === null || !Number.isFinite(value)) return 'Moderate'

  if (index === 'european') {
    if (value <= 20) return 'Good'
    if (value <= 40) return 'Moderate'
    if (value <= 60) return 'Unhealthy for Sensitive Groups'
    if (value <= 80) return 'Unhealthy'
    if (value <= 100) return 'Very Unhealthy'
    return 'Hazardous'
  }

  if (value <= 50) return 'Good'
  if (value <= 100) return 'Moderate'
  if (value <= 150) return 'Unhealthy for Sensitive Groups'
  if (value <= 200) return 'Unhealthy'
  if (value <= 300) return 'Very Unhealthy'
  return 'Hazardous'
}

export function calculateTrend(
  forecast: ForecastPoint[],
): 'improving' | 'worsening' | 'stable' {
  const upcoming = forecast.slice(0, 24).filter((point) => point.pm2_5 !== null)
  if (upcoming.length < 6) return 'stable'

  const firstThird = upcoming.slice(0, Math.ceil(upcoming.length / 3))
  const lastThird = upcoming.slice(-Math.ceil(upcoming.length / 3))
  const average = (points: ForecastPoint[]) =>
    points.reduce((sum, point) => sum + (point.pm2_5 ?? 0), 0) / points.length
  const difference = average(lastThird) - average(firstThird)

  if (difference < -2) return 'improving'
  if (difference > 2) return 'worsening'
  return 'stable'
}

function windowFromPoint(
  point: ForecastPoint,
  type: 'best' | 'worst',
): OutdoorWindow {
  const start = new Date(point.time)
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000)
  const aqi = point.usAqi ?? point.europeanAqi
  return {
    start: start.toISOString(),
    end: end.toISOString(),
    label:
      type === 'best'
        ? 'Lower pollution 2-hour window'
        : 'Higher pollution 2-hour window',
    pm2_5: point.pm2_5,
    aqi,
    category: getAQICategory(aqi, point.usAqi !== null ? 'us' : 'european'),
  }
}

export function findOutdoorWindows(forecast: ForecastPoint[]): {
  best: OutdoorWindow
  worst: OutdoorWindow
} {
  const next24 = forecast
    .slice(0, 24)
    .filter(
      (point) =>
        point.pm2_5 !== null ||
        point.usAqi !== null ||
        point.europeanAqi !== null,
    )
  if (next24.length === 0) return { best: null, worst: null }

  const score = (point: ForecastPoint): number => {
    if (point.pm2_5 !== null) return point.pm2_5
    return point.usAqi ?? point.europeanAqi ?? Number.POSITIVE_INFINITY
  }

  const best = next24.reduce((lowest, point) =>
    score(point) < score(lowest) ? point : lowest,
  )
  const worst = next24.reduce((highest, point) =>
    score(point) > score(highest) ? point : highest,
  )
  return {
    best: windowFromPoint(best, 'best'),
    worst: windowFromPoint(worst, 'worst'),
  }
}
