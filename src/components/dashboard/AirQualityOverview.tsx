import { Activity, CloudSun, RotateCcw, ShieldAlert, Timer } from 'lucide-react'
import type { AirQualitySnapshot, AQICategory } from '../../types/airQuality'
import { useAccessibility } from '../../contexts/AccessibilityContext'
import type { MessageKey } from '../../contexts/AccessibilityContext'

type Props = {
  snapshot: AirQualitySnapshot | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
  hasLocation: boolean
}

function categoryClasses(category: AQICategory): string {
  if (category === 'Good')
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
  if (category === 'Moderate')
    return 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900/40 dark:text-yellow-100'
  if (category === 'Unhealthy for Sensitive Groups')
    return 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-100'
  if (category === 'Unhealthy')
    return 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-100'
  if (category === 'Very Unhealthy')
    return 'bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-100'
  return 'bg-rose-950 text-white'
}

function formatTime(
  value: string | undefined,
  timezone?: string,
  locale = 'en',
): string {
  if (!value) return 'Not available'
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(timezone ? { timeZone: timezone } : {}),
  }).format(new Date(value))
}

function weatherLabel(code: number | null | undefined): MessageKey {
  if (code === null || code === undefined) return 'Not available'
  if (code <= 1) return 'Clear or mostly clear'
  if (code <= 3) return 'Partly cloudy'
  if (code <= 48) return 'Foggy'
  if (code <= 67) return 'Rain or drizzle'
  if (code <= 77) return 'Snow'
  if (code <= 99) return 'Rain or storm'
  return 'Mixed conditions'
}

export function AirQualityOverview({
  snapshot,
  isLoading,
  error,
  onRetry,
  hasLocation,
}: Props) {
  const { settings, t } = useAccessibility()
  if (!hasLocation) {
    return (
      <section
        aria-labelledby="air-outlook-title"
        className="relative overflow-hidden rounded-[26px] bg-forest p-5 text-white shadow-lift sm:p-8"
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint">
          {t('Local air outlook')}
        </p>
        <h2
          className="mt-4 font-display text-[1.8rem] font-medium tracking-tight"
          id="air-outlook-title"
        >
          {t('Choose a location to see local air quality.')}
        </h2>
        <p className="mt-3 max-w-md text-sm leading-6 text-white/75">
          {t(
            'Search for a city or use your location to load current conditions and the next 48 hours of forecast data.',
          )}
        </p>
      </section>
    )
  }

  if (isLoading) {
    return (
      <section
        aria-label={t('Loading air-quality data')}
        aria-busy="true"
        className="rounded-[26px] border border-line bg-surface p-5 shadow-card sm:p-8"
        role="status"
      >
        <div className="animate-pulse">
          <div className="h-4 w-32 rounded bg-line" />
          <div className="mt-5 h-10 w-64 max-w-full rounded bg-line" />
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[0, 1, 2].map((item) => (
              <div className="h-28 rounded-2xl bg-canvas" key={item} />
            ))}
          </div>
        </div>
        <span className="sr-only">{t('Loading live air-quality data')}</span>
      </section>
    )
  }

  if (!snapshot) return null

  const next24 = snapshot.forecast.slice(0, 24)
  const pmValues = next24
    .map((point) => point.pm2_5)
    .filter((value): value is number => value !== null)
  const maximum = Math.max(...pmValues, 1)
  const chartPoints = pmValues
    .map(
      (value, index) =>
        `${(index / Math.max(pmValues.length - 1, 1)) * 600},${110 - (value / maximum) * 90}`,
    )
    .join(' ')

  const pollutantCards = [
    ['PM2.5', snapshot.pollutants.pm2_5],
    ['PM10', snapshot.pollutants.pm10],
    ['NO2', snapshot.pollutants.nitrogenDioxide],
    ['O3', snapshot.pollutants.ozone],
    ['CO', snapshot.pollutants.carbonMonoxide],
    ['SO2', snapshot.pollutants.sulphurDioxide],
  ] as const

  return (
    <div className="space-y-5">
      <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 border-b border-line bg-surface/95 px-4 py-2 shadow-sm backdrop-blur md:hidden">
        <span className="truncate text-sm font-semibold text-ink">
          {snapshot.locationName}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-ink">
          <Activity aria-hidden="true" className="h-4 w-4" />
          {t('Current AQI')} {snapshot.currentAqi ?? '—'} ·{' '}
          {t(snapshot.category)}
        </span>
      </div>
      {snapshot.isDemoData && (
        <section
          aria-label={t('Demo data notice')}
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
          role="alert"
        >
          <div>
            <p className="font-semibold">
              {t(
                'Showing demo data because live air-quality data is unavailable.',
              )}
            </p>
            {error && <p className="mt-1 text-sm opacity-80">{error}</p>}
          </div>
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-lg border border-current px-3 py-2 text-sm font-semibold"
            onClick={onRetry}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            {t('Retry')}
          </button>
        </section>
      )}

      {error && !snapshot.isDemoData && (
        <section
          className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-900"
          role="alert"
        >
          <p>{t('Live air-quality data could not be retrieved.')}</p>
          <button
            className="focus-ring inline-flex shrink-0 items-center gap-2 rounded-lg border border-current px-3 py-2 text-sm font-semibold"
            onClick={onRetry}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" /> {t('Retry')}
          </button>
        </section>
      )}

      <section
        aria-labelledby="air-outlook-title"
        className="overflow-hidden rounded-[26px] bg-forest p-5 text-white shadow-lift sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mint">
              {t('Local air outlook')}
            </p>
            <h2
              className="mt-2 font-display text-2xl font-semibold tracking-tight"
              id="air-outlook-title"
            >
              {snapshot.locationName}, {snapshot.country}
            </h2>
            <p className="mt-2 text-sm text-white/70">
              {t('Updated')}{' '}
              {formatTime(
                snapshot.retrievedAt,
                snapshot.timezone,
                settings.language === 'Hindi' ? 'hi-IN' : 'en',
              )}
            </p>
          </div>
          {snapshot.isDemoData && (
            <span className="rounded-full bg-amber-300 px-3 py-1.5 text-xs font-bold text-amber-950">
              {t('Demo data')}
            </span>
          )}
        </div>
        <div className="mt-7 grid items-center gap-6 sm:grid-cols-[minmax(0,1fr)_160px]">
          <div>
            <p className="text-sm text-white/75">{t('Current AQI')}</p>
            <div className="mt-2 flex items-center gap-3">
              <span className="font-display text-5xl font-semibold">
                {snapshot.currentAqi ?? '—'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${categoryClasses(snapshot.category)}`}
              >
                <Activity aria-hidden="true" className="h-4 w-4" />
                {t(snapshot.category)}
              </span>
            </div>
            <p className="mt-4 max-w-xl text-sm leading-6 text-white/75">
              {t(
                'PM2.5 is a key pollutant during winter smog. Higher levels can be a greater concern for children, older adults, and people with respiratory or heart conditions.',
              )}
            </p>
          </div>
          {snapshot.weather && (
            <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 text-sm">
              <CloudSun aria-hidden="true" className="mb-3 h-5 w-5 text-mint" />
              <p className="font-semibold">
                {snapshot.weather.temperature !== null
                  ? `${snapshot.weather.temperature.toFixed(1)}°C`
                  : t('Temperature unavailable')}
              </p>
              <p className="mt-1 text-white/70">
                {t(weatherLabel(snapshot.weather.weatherCode))}
              </p>
              {snapshot.weather.windSpeed !== null && (
                <p className="mt-1 text-white/70">
                  {t('Wind')} {snapshot.weather.windSpeed.toFixed(1)} km/h
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <section
        aria-labelledby="pollutants-title"
        className="rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <h3
          className="font-display text-xl font-semibold text-ink"
          id="pollutants-title"
        >
          {t('Current pollutants')}
        </h3>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {pollutantCards.map(([label, reading]) => (
            <div className="rounded-xl bg-canvas p-3" key={label}>
              <p className="text-xs font-semibold text-muted">{label}</p>
              <p className="mt-2 text-xl font-semibold text-ink">
                {reading.value !== null
                  ? reading.value.toFixed(reading.value >= 100 ? 0 : 1)
                  : '—'}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {reading.value !== null ? reading.unit : t('Unavailable')}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="trend-title"
        className="rounded-2xl border border-line bg-surface p-5 shadow-card"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              className="font-display text-xl font-semibold text-ink"
              id="trend-title"
            >
              {t('Next 24-hour PM2.5 trend')}
            </h3>
            <p className="mt-1 text-sm capitalize text-muted">
              {t('Forecast trend')}:{' '}
              {t(
                snapshot.trend === 'improving'
                  ? 'Trending lower'
                  : snapshot.trend === 'worsening'
                    ? 'Trending higher'
                    : 'Broadly stable',
              )}
            </p>
          </div>
        </div>
        {pmValues.length > 0 ? (
          <svg
            aria-label={`${t('PM2.5 trend is')} ${t(snapshot.trend === 'improving' ? 'Trending lower' : snapshot.trend === 'worsening' ? 'Trending higher' : 'Broadly stable')}`}
            className="mt-5 h-40 w-full"
            role="img"
            viewBox="0 0 600 120"
          >
            <line
              stroke="rgb(var(--color-line))"
              x1="0"
              x2="600"
              y1="110"
              y2="110"
            />
            <polyline
              fill="none"
              points={chartPoints}
              stroke="#245c49"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="5"
            />
          </svg>
        ) : (
          <p className="mt-5 text-sm text-muted">
            {t('Hourly PM2.5 values are not available.')}
          </p>
        )}
        <p className="text-xs text-muted">
          {pmValues.length > 0
            ? `${t('Highest displayed PM2.5')}: ${maximum.toFixed(1)} µg/m³`
            : ''}
        </p>
        <table className="sr-only">
          <caption>{t('Forecast data table')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('Forecast time')}</th>
              <th scope="col">PM2.5</th>
            </tr>
          </thead>
          <tbody>
            {next24.map((point) => (
              <tr key={point.time}>
                <th scope="row">
                  {formatTime(
                    point.time,
                    snapshot.timezone,
                    settings.language === 'Hindi' ? 'hi-IN' : 'en',
                  )}
                </th>
                <td>
                  {point.pm2_5 === null
                    ? t('Unavailable')
                    : `${point.pm2_5} µg/m³`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section
        aria-labelledby="windows-title"
        className="grid gap-4 md:grid-cols-2"
      >
        <h3 className="sr-only" id="windows-title">
          {t('Outdoor windows')}
        </h3>
        {[
          [
            t('Best outdoor window'),
            snapshot.bestOutdoorWindow,
            'text-emerald-700 dark:text-emerald-300',
          ],
          [
            t('Worst outdoor window'),
            snapshot.worstOutdoorWindow,
            'text-amber-800 dark:text-amber-300',
          ],
        ].map(([title, window, tone]) => (
          <article
            className="rounded-2xl border border-line bg-surface p-5 shadow-card"
            key={String(title)}
          >
            {typeof window === 'object' && window !== null ? (
              <>
                <div className="flex items-center gap-2">
                  {title === 'Best outdoor window' ? (
                    <Timer aria-hidden="true" className="h-4 w-4 text-forest" />
                  ) : (
                    <ShieldAlert
                      aria-hidden="true"
                      className="h-4 w-4 text-amber-700"
                    />
                  )}
                  <h4 className="font-semibold text-ink">{String(title)}</h4>
                </div>
                <p className={`mt-3 text-lg font-semibold ${String(tone)}`}>
                  {formatTime(window.start, snapshot.timezone)} –{' '}
                  {formatTime(window.end, snapshot.timezone)}
                </p>
                <p className="mt-2 text-sm text-muted">
                  {window.pm2_5 !== null
                    ? `PM2.5 around ${window.pm2_5.toFixed(1)} µg/m³`
                    : t('PM2.5 unavailable')}
                  {window.aqi !== null ? ` · AQI ${window.aqi}` : ''}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">
                {t(
                  'A reliable outdoor window could not be identified from the available forecast.',
                )}
              </p>
            )}
          </article>
        ))}
      </section>

      <p className="text-xs text-muted">
        {t('Data source')}:{' '}
        <a
          className="focus-ring inline-flex min-h-11 items-center underline"
          href="https://open-meteo.com/"
          rel="noreferrer"
          target="_blank"
        >
          {t('Open-Meteo')}
        </a>
        .{' '}
        {t(
          'Forecasts are estimates and should be used cautiously with local guidance.',
        )}
      </p>
    </div>
  )
}
