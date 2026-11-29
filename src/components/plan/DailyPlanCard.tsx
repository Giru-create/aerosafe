import { Copy, RefreshCcw } from 'lucide-react'
import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import type { AirQualitySnapshot } from '../../types/airQuality'
import { useAccessibility } from '../../contexts/AccessibilityContext'

type Props = {
  plan: DailyPlan
  snapshot: AirQualitySnapshot
  copied: boolean
  language: 'English' | 'Hindi'
  onCopy: () => void
  onRegenerate: () => void
}

export function DailyPlanCard({
  plan,
  snapshot,
  copied,
  language,
  onCopy,
  onRegenerate,
}: Props) {
  const { t } = useAccessibility()
  const riskLevel =
    language === 'Hindi'
      ? (
          {
            low: 'कम',
            moderate: 'मध्यम',
            high: 'उच्च',
            'very high': 'बहुत अधिक',
          } as const
        )[plan.riskLevel]
      : plan.riskLevel
  const riskClass =
    plan.riskLevel === 'very high'
      ? 'bg-rose-950 text-white'
      : plan.riskLevel === 'high'
        ? 'bg-red-100 text-red-900'
        : plan.riskLevel === 'moderate'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-emerald-100 text-emerald-900'

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest">
            {t('Personalized 24-hour plan')}
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink">
            {plan.headline}
          </h1>
          <span
            className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold ${riskClass}`}
          >
            {t('Household risk:')} {riskLevel}
          </span>
          <p className="mt-2 text-sm text-muted">
            {snapshot.locationName}, {snapshot.country} · AQI{' '}
            {snapshot.currentAqi ?? t('unavailable')} ({t(snapshot.category)}) ·
            PM2.5{' '}
            {snapshot.pollutants.pm2_5.value?.toFixed(1) ?? t('unavailable')}{' '}
            µg/m³
            {snapshot.isDemoData
              ? ` · ${t('Demo data')}`
              : ` · ${t('Current air-quality data')}`}
          </p>
        </div>
        <ul
          aria-label={t('Plan data sources')}
          className="mt-3 flex flex-wrap gap-2"
        >
          {plan.dataSource.map((source) => (
            <li
              className="rounded-full bg-canvas px-3 py-1 text-xs capitalize text-muted"
              key={source}
            >
              {source === 'live'
                ? t('Current air data')
                : source === 'forecast'
                  ? t('Forecast estimates')
                  : source === 'user-profile'
                    ? t('Your profile')
                    : t('General guidance')}
            </li>
          ))}
        </ul>
        <span
          className={`rounded-full px-3 py-1.5 text-xs font-bold ${plan.isFallback ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}
        >
          {plan.isFallback
            ? t('Rule-based fallback plan')
            : t('AI-generated plan')}
        </span>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink"
          onClick={onRegenerate}
          type="button"
        >
          <RefreshCcw aria-hidden="true" className="h-4 w-4" />{' '}
          {t('Regenerate plan')}
        </button>
        <button
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink"
          onClick={onCopy}
          type="button"
        >
          <Copy aria-hidden="true" className="h-4 w-4" />{' '}
          {copied ? t('Copied') : t('Copy plan')}
        </button>
      </div>
      <p className="mt-3 text-xs text-muted">
        {t('Generated')}{' '}
        {new Date(plan.planGeneratedAt).toLocaleString(
          language === 'Hindi' ? 'hi-IN' : 'en-US',
        )}{' '}
        · {t('Confidence')} {plan.confidenceScore}/100
      </p>
    </>
  )
}
