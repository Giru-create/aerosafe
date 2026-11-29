import { Activity, Clock3 } from 'lucide-react'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../../types/profile'
import { formatForecastTime, trendPoints } from './alternativesHelpers'

export function AlternativesAirContext({
  snapshot,
  profile,
  risk,
  t,
  locale,
}: {
  snapshot: AirQualitySnapshot
  profile: FamilyProfile | null
  risk: RiskAssessment | null
  t: (text: string) => string
  locale: string
}) {
  const points = trendPoints(snapshot)
  return (
    <section
      aria-label={t('Current and forecast air quality')}
      className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"
    >
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Activity aria-hidden="true" className="h-4 w-4 text-forest" />
            {t('Outdoor air now')}
          </h2>
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${snapshot.isDemoData ? 'bg-amber-100 text-amber-950' : 'bg-emerald-100 text-emerald-900'}`}>
            {snapshot.isDemoData ? t('Demo data') : t('Live data')}
          </span>
        </div>
        <p className="mt-4 text-sm font-medium text-muted">{snapshot.locationName}, {snapshot.country}</p>
        <p className="mt-1 text-xs text-muted">{t('Outdoor conditions')} · Open-Meteo</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-canvas p-3">
            <p className="text-xs text-muted">PM2.5</p>
            <p className="mt-1 text-xl font-semibold text-ink">{snapshot.pollutants.pm2_5.value === null ? t('Unavailable') : `${snapshot.pollutants.pm2_5.value} ${snapshot.pollutants.pm2_5.unit}`}</p>
          </div>
          <div className="rounded-xl bg-canvas p-3">
            <p className="text-xs text-muted">AQI</p>
            <p className="mt-1 text-xl font-semibold text-ink">{snapshot.currentAqi ?? t('Unavailable')}</p>
            <p className="text-xs text-muted">{snapshot.currentAqi === null ? t('Category unavailable') : t(snapshot.category)}</p>
          </div>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">{t('User-provided routine and profile')}: {profile ? t('available') : t('not provided')} · {t('Household risk context')}: {risk?.level ? t(risk.level) : t('not available')}</p>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Clock3 aria-hidden="true" className="h-4 w-4 text-forest" />
          {t('Next 24-hour PM2.5 / AQI trend')}
        </div>
        <p className="mt-2 text-sm font-semibold text-ink">
          {t('Forecast PM2.5 is')} {t(snapshot.trend === 'improving' ? 'Trending lower' : snapshot.trend === 'worsening' ? 'Trending higher' : 'Broadly stable')}.
        </p>
        {points.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[380px] text-left text-xs">
              <caption className="sr-only">{t('Available forecast points during the next 24 hours')}</caption>
              <thead><tr className="border-b border-line text-muted"><th className="pb-2 pr-3">{t('Forecast time')}</th><th className="pb-2 pr-3">PM2.5</th><th className="pb-2">AQI</th></tr></thead>
              <tbody>{points.filter((_, index) => index % 4 === 0 || index === points.length - 1).map((point) => (
                <tr className="border-b border-line/70 text-ink" key={point.time}>
                  <td className="py-2 pr-3">{formatForecastTime(point.time.slice(0, 16), snapshot.timezone, locale)}</td>
                  <td className="py-2 pr-3">{point.pm2_5 === null ? t('Unavailable') : `${point.pm2_5} µg/m³`}</td>
                  <td className="py-2">{point.usAqi ?? point.europeanAqi ?? t('Unavailable')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">{t('No usable forecast points are available. Outdoor activity will not be recommended.')}</p>
        )}
        <p className="mt-3 text-xs leading-5 text-muted">{t('Forecast estimates, not route-level or personal exposure measurements. Follow local official advisories.')}</p>
      </div>
    </section>
  )
}
