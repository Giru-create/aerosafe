import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Check,
  Clock3,
  House,
  ShieldCheck,
} from 'lucide-react'
import type { AirQualitySnapshot, GeoLocation } from '../../types/airQuality'
import type { IndoorRiskLevel } from '../../types/indoorCoach'
import type { FamilyProfile } from '../../types/profile'
import { getChecklistDate } from '../../services/indoorChecklist'
import { explainIndoorRecommendations } from '../../services/indoorExplanation'
import { assessFamilyRisk } from '../../utils/riskEngine'
import { createIndoorCoachPlan } from '../../utils/indoorCoach'
import { IndoorChecklist } from './IndoorChecklist'
import { useAccessibility } from '../../contexts/AccessibilityContext'

type Props = {
  snapshot: AirQualitySnapshot | null
  location: GeoLocation | null
  profile: FamilyProfile | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

function formatDataTime(
  value: string,
  timezone: string,
  locale: string,
): string {
  const hasOffset = /Z$|[+-]\d\d:\d\d$/.test(value)
  if (hasOffset) {
    const date = new Date(value)
    if (Number.isFinite(date.getTime())) {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone,
      }).format(date)
    }
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value)
  if (!match) return value
  const date = new Date(
    Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
    ),
  )
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date)
}

function trendLabel(
  snapshot: AirQualitySnapshot,
  t: (key: string) => string,
): string {
  const readings = snapshot.forecast
    .slice(0, 24)
    .map((point) => point.pm2_5)
    .filter(
      (value): value is number => value !== null && Number.isFinite(value),
    )
  if (readings.length === 0)
    return t('PM2.5 trend is unavailable from the supplied forecast.')
  const min = Math.min(...readings)
  const max = Math.max(...readings)
  const valueText = `${min.toFixed(1)}–${max.toFixed(1)} µg/m³ across ${readings.length} available forecast hours`
  const direction =
    snapshot.trend === 'improving'
      ? t('Forecast PM2.5 is trending lower')
      : snapshot.trend === 'worsening'
        ? t('Forecast PM2.5 is trending higher')
        : t('Forecast PM2.5 is broadly stable')
  return `${direction}: ${valueText}.`
}

function trendHeading(
  snapshot: AirQualitySnapshot,
  t: (key: string) => string,
): string {
  const hasForecastPm25 = snapshot.forecast
    .slice(0, 24)
    .some((point) => point.pm2_5 !== null && Number.isFinite(point.pm2_5))
  if (!hasForecastPm25) return t('Trend unavailable')
  if (snapshot.trend === 'improving') return t('Trending lower')
  if (snapshot.trend === 'worsening') return t('Trending higher')
  return t('Broadly stable')
}

function riskClasses(level: IndoorRiskLevel): string {
  if (level === 'low')
    return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
  if (level === 'moderate')
    return 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100'
  if (level === 'high')
    return 'bg-orange-100 text-orange-950 dark:bg-orange-950 dark:text-orange-100'
  return 'bg-red-100 text-red-950 dark:bg-red-950 dark:text-red-100'
}

function formatForecastTime(
  value: string | null,
  timezone: string,
  locale: string,
): string {
  if (!value) return 'Not available'
  return formatDataTime(value, timezone, locale)
}

export function IndoorAirCoachPage({
  snapshot: selectedSnapshot,
  location,
  profile,
  isLoading: dataIsLoading,
  error,
  onRetry,
}: Props) {
  const { settings, t } = useAccessibility()
  const locale = settings.language === 'Hindi' ? 'hi-IN' : 'en'
  const [now, setNow] = useState(() => new Date())
  const [isExplaining, setIsExplaining] = useState(false)
  const [explanationResult, setExplanationResult] = useState<{
    contextKey: string
    explanations: Record<string, string>
    message: string | null
  } | null>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const isSnapshotForSelectedLocation = Boolean(
    selectedSnapshot &&
    (!location ||
      (selectedSnapshot.latitude === location.latitude &&
        selectedSnapshot.longitude === location.longitude)),
  )
  const snapshot = isSnapshotForSelectedLocation ? selectedSnapshot : null
  const isLoading =
    dataIsLoading || (location !== null && !isSnapshotForSelectedLocation)
  const risk = useMemo(
    () =>
      snapshot && profile ? assessFamilyRisk(snapshot, profile, now) : null,
    [now, profile, snapshot],
  )

  const plan = useMemo(() => {
    if (!snapshot || !profile || !risk) return null
    return createIndoorCoachPlan({
      snapshot,
      forecast: snapshot.forecast,
      profile,
      risk,
      planningTime: now,
    })
  }, [now, profile, risk, snapshot])
  const explanationContextKey =
    snapshot && profile ? `${snapshot.retrievedAt}:${profile.updatedAt}` : ''
  const aiExplanations =
    explanationResult?.contextKey === explanationContextKey
      ? explanationResult.explanations
      : {}
  const explanationMessage =
    explanationResult?.contextKey === explanationContextKey
      ? explanationResult.message
      : null

  async function explainPlan() {
    if (
      !snapshot ||
      !profile ||
      !risk ||
      !plan ||
      !profile.aiDataSharingAcknowledged
    )
      return
    setIsExplaining(true)
    setExplanationResult({
      contextKey: explanationContextKey,
      explanations: {},
      message: null,
    })
    try {
      const result = await explainIndoorRecommendations({
        snapshot,
        profile,
        risk,
        recommendations: plan.recommendations,
      })
      if (result.isFallback) {
        setExplanationResult({
          contextKey: explanationContextKey,
          explanations: {},
          message:
            result.message ??
            'AI explanations are unavailable; rule-based guidance remains shown.',
        })
      } else {
        setExplanationResult({
          contextKey: explanationContextKey,
          explanations: Object.fromEntries(
            result.explanations.map(({ id, explanation }) => [id, explanation]),
          ),
          message:
            'AI-enhanced explanations are shown alongside the unchanged rule-based recommendations.',
        })
      }
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : 'The AI explanation service is unavailable.'
      setExplanationResult({
        contextKey: explanationContextKey,
        explanations: {},
        message: `${message} Rule-based recommendations remain available.`,
      })
    } finally {
      setIsExplaining(false)
    }
  }

  return (
    <main
      aria-labelledby="indoor-air-title"
      className="min-w-0"
      id="main-content"
      data-page-route="indoor-air"
      tabIndex={-1}
    >
      <header className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-forest">
          {t('Practical guidance for your home')}
        </p>
        <h1
          className="mt-2 font-display text-3xl font-semibold tracking-[-0.05em] text-ink sm:text-[2.4rem]"
          id="indoor-air-title"
        >
          {t('Indoor Air Coach')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">
          {t(
            'Use outdoor air-quality trends and your household profile to choose cautious, practical steps indoors.',
          )}
        </p>
      </header>

      <p className="mb-5 rounded-xl border border-line bg-surface p-3 text-xs leading-5 text-muted">
        {t(
          'AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
        )}
      </p>

      {isLoading && !snapshot && (
        <div
          aria-busy="true"
          aria-label={t('Loading indoor air context')}
          className="animate-pulse rounded-2xl border border-line bg-surface p-5"
          role="status"
        >
          <div className="h-5 w-1/2 rounded bg-line" />
          <div className="mt-4 h-24 rounded-xl bg-canvas" />
          <span className="sr-only">
            {t('Loading current and forecast air-quality context')}
          </span>
        </div>
      )}

      {error && (
        <div
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
          role={snapshot ? 'status' : 'alert'}
        >
          <p>
            {snapshot?.isDemoData
              ? t('The values below are clearly labeled demo data.')
              : t('Live air-quality data could not be retrieved.')}
          </p>
          <button
            className="focus-ring rounded-lg border border-current px-3 py-2 text-sm font-semibold"
            onClick={onRetry}
            type="button"
          >
            {t('Retry live data')}
          </button>
        </div>
      )}

      {!snapshot && !isLoading && (
        <section
          className="rounded-2xl border border-line bg-surface p-6 shadow-card"
          role="status"
        >
          <div className="flex items-start gap-3">
            <House
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-forest"
            />
            <div>
              <h2 className="font-semibold text-ink">
                {error
                  ? t('Air-quality data could not be loaded')
                  : t('Choose a location to get started')}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                {t(
                  'Use the location search above to load current outdoor air quality and the next 24-hour forecast. Indoor conditions are not measured by AeroSafe.',
                )}
              </p>
              {error && (
                <button
                  className="focus-ring mt-4 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"
                  onClick={onRetry}
                  type="button"
                >
                  {t('Retry')}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {snapshot && (
        <>
          <section
            aria-label={t('Current outdoor air quality')}
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Activity
                    aria-hidden="true"
                    className="h-4 w-4 text-forest"
                  />
                  {t('Outdoor air now')}
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${snapshot.isDemoData ? 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'}`}
                >
                  {snapshot.isDemoData ? t('Demo data') : t('Live data')}
                </span>
              </div>
              <p className="mt-4 text-sm font-medium text-muted">
                {snapshot.locationName}, {snapshot.country}
              </p>
              <p className="mt-1 text-xs text-muted">
                {t('Outdoor conditions')} · Open-Meteo
              </p>
              <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-2">
                <div>
                  <p className="text-xs text-muted">PM2.5</p>
                  <p className="mt-0.5 text-2xl font-semibold text-ink">
                    {snapshot.pollutants.pm2_5.value === null
                      ? '—'
                      : `${snapshot.pollutants.pm2_5.value} ${snapshot.pollutants.pm2_5.unit}`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">{t('AQI category')}</p>
                  <p className="mt-0.5 text-sm font-semibold text-ink">
                    {snapshot.currentAqi === null
                      ? t('Not available')
                      : t(snapshot.category)}
                  </p>
                  <p className="text-xs text-muted">
                    AQI {snapshot.currentAqi ?? t('not available')}
                  </p>
                </div>
              </div>
              <p className="mt-4 text-xs text-muted">
                {t('Retrieved')}{' '}
                {formatDataTime(
                  snapshot.retrievedAt,
                  snapshot.timezone,
                  locale,
                )}{' '}
                ({snapshot.timezone})
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Activity aria-hidden="true" className="h-4 w-4 text-forest" />
                {t('Next 24-hour outdoor trend')}
              </div>
              <p className="mt-4 text-lg font-semibold text-ink">
                {trendHeading(snapshot, t)}
              </p>
              <p className="mt-2 text-sm leading-6 text-muted">
                {trendLabel(snapshot, t)}
              </p>
              <p className="mt-3 text-xs leading-5 text-muted">
                {t(
                  'Forecast estimates, not indoor measurements. Review official local advisories before changing ventilation.',
                )}
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:col-span-2 xl:col-span-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Clock3 aria-hidden="true" className="h-4 w-4 text-forest" />
                {t('Data and household context')}
              </div>
              <p className="mt-4 text-sm leading-6 text-muted">
                {t(
                  'Forecast: Open-Meteo estimates. Household details: user-provided Family Profile. Recommendations: general guidance.',
                )}
              </p>
              <p className="mt-3 text-xs leading-5 text-muted">
                {t(
                  'Indoor pollution can differ from outdoor readings. AeroSafe does not measure indoor air.',
                )}
              </p>
            </div>
          </section>

          {profile && risk && plan ? (
            <>
              <section
                aria-label={t('Household indoor planning risk')}
                className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:flex sm:items-center sm:justify-between sm:gap-6"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-muted">
                    {t('Household-specific planning indicator')}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-ink">
                    {t('Indoor air planning risk')}
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
                    {t(
                      'A precautionary estimate based on outdoor data, household profile, and the existing risk engine—not an indoor measurement or health assessment.',
                    )}
                  </p>
                </div>
                <div className="mt-4 flex shrink-0 items-center gap-3 sm:mt-0">
                  <span
                    className={`rounded-full px-3 py-1.5 text-sm font-bold capitalize ${riskClasses(plan.overallIndoorRisk)}`}
                  >
                    {t(plan.overallIndoorRisk)}
                  </span>
                  <span className="text-xs text-muted">
                    {t('Input confidence')} {plan.confidenceScore}%
                  </span>
                </div>
              </section>

              <section
                aria-labelledby="ventilation-title"
                className="mt-5 rounded-2xl border border-forest/20 bg-mint p-5 shadow-card dark:border-line dark:bg-surface sm:p-6"
              >
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/70 text-forest dark:bg-canvas">
                    <House aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
                      {t('Next 24 hours · forecast-based')}
                    </p>
                    <h2
                      className="mt-1 font-display text-xl font-semibold text-ink"
                      id="ventilation-title"
                    >
                      {t('Best available ventilation window')}
                    </h2>
                    <p className="mt-2 text-sm font-semibold leading-6 text-ink">
                      {plan.safeVentilationWindow.recommendation}
                    </p>
                    {plan.safeVentilationWindow.start && (
                      <p className="mt-1 text-sm text-muted">
                        {formatForecastTime(
                          plan.safeVentilationWindow.start,
                          snapshot.timezone,
                          locale,
                        )}{' '}
                        –{' '}
                        {formatForecastTime(
                          plan.safeVentilationWindow.end,
                          snapshot.timezone,
                          locale,
                        )}{' '}
                        ({snapshot.timezone})
                      </p>
                    )}
                    <p className="mt-2 text-sm leading-6 text-muted">
                      {plan.safeVentilationWindow.pm2_5 !== null
                        ? `${t('Expected forecast PM2.5')}: ${plan.safeVentilationWindow.pm2_5} µg/m³`
                        : plan.safeVentilationWindow.category
                          ? `${t('Expected forecast AQI category')}: ${t(plan.safeVentilationWindow.category)}`
                          : `${t('Expected PM2.5/AQI')}: ${t('not available')}`}
                      {plan.safeVentilationWindow.aqi !== null &&
                        ` · AQI ${plan.safeVentilationWindow.aqi}`}
                    </p>
                    <details className="mt-3 rounded-xl bg-white/50 p-3 text-sm dark:bg-canvas">
                      <summary className="focus-ring cursor-pointer rounded font-semibold text-forest">
                        {t('Why this recommendation?')}
                      </summary>
                      <p className="mt-2 leading-6 text-muted">
                        {plan.safeVentilationWindow.reason}
                      </p>
                      <p className="mt-2 text-xs font-medium text-muted">
                        {t('Confidence')}:{' '}
                        {t(plan.safeVentilationWindow.confidence)}.
                        {t(
                          'Ventilate only if weather, local conditions, and official advisories permit.',
                        )}
                      </p>
                    </details>
                  </div>
                  <ShieldCheck
                    aria-hidden="true"
                    className="hidden h-6 w-6 shrink-0 text-forest sm:block"
                  />
                </div>
              </section>

              <section aria-labelledby="recommendations-title" className="mt-8">
                <div className="mb-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
                    {t('Actions for your household')}
                  </p>
                  <h2
                    className="mt-1 font-display text-2xl font-semibold tracking-[-0.04em] text-ink"
                    id="recommendations-title"
                  >
                    {t('Personalized indoor actions')}
                  </h2>
                </div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
                  <p className="max-w-2xl text-sm leading-6 text-muted">
                    {t(
                      'Optional Gemini explanations add plain-language context only. They cannot change the actions above.',
                    )}
                  </p>
                  {profile.aiDataSharingAcknowledged ? (
                    <button
                      className="focus-ring inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                      disabled={isExplaining}
                      onClick={() => void explainPlan()}
                      type="button"
                    >
                      {isExplaining
                        ? t('Explaining…')
                        : t('Explain my indoor plan')}
                    </button>
                  ) : (
                    <p className="text-xs leading-5 text-muted">
                      {t(
                        'AI sharing is off. To opt in, review the data-sharing choice on your',
                      )}{' '}
                      <a
                        className="focus-ring rounded font-semibold text-forest underline"
                        href="#daily-plan"
                      >
                        {t('Daily Smog Plan')}
                      </a>{' '}
                      page.
                    </p>
                  )}
                </div>
                {isExplaining && (
                  <p className="mb-4 text-sm text-muted" role="status">
                    {t(
                      'Preparing optional explanations. Your rule-based plan remains available.',
                    )}
                  </p>
                )}
                {explanationMessage && (
                  <p
                    className="mb-4 rounded-xl border border-line bg-surface p-3 text-sm text-muted"
                    role="status"
                  >
                    {explanationMessage}
                  </p>
                )}
                <ul className="grid gap-4 lg:grid-cols-2">
                  {plan.recommendations.map((item) => (
                    <li
                      className="rounded-2xl border border-line bg-surface p-5 shadow-card"
                      key={item.id}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-canvas px-2.5 py-1 text-[11px] font-semibold text-muted">
                          {t(item.category)}
                        </span>
                        <span className="text-xs font-medium capitalize text-muted">
                          {t(item.effectiveness)} {t('expected usefulness')} ·{' '}
                          {t(item.confidence)} {t('confidence')}
                        </span>
                      </div>
                      <h3 className="mt-3 font-semibold text-ink">
                        {t(item.title)}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-ink">
                        {t(item.action)}
                      </p>
                      <p className="mt-2 text-xs text-muted">
                        <strong className="font-semibold text-ink">
                          {t('When')}:
                        </strong>{' '}
                        {t(item.whenToDoIt)}
                      </p>
                      <p className="mt-2 text-xs text-muted">
                        <strong className="font-semibold text-ink">
                          {t('For')}:
                        </strong>{' '}
                        {item.appliesTo.map((item) => t(item)).join(', ')}
                        {' · '}
                        <strong className="font-semibold text-ink">
                          {t('Cost')}:
                        </strong>{' '}
                        {t(item.costTier)}
                      </p>
                      <details className="mt-3 rounded-xl bg-canvas p-3 text-sm">
                        <summary className="focus-ring cursor-pointer rounded font-semibold text-forest">
                          {t('Why this recommendation?')}
                        </summary>
                        <p className="mt-2 leading-6 text-muted">
                          {t(item.whyItHelps)}
                        </p>
                        <p className="mt-2 text-xs leading-5 text-muted">
                          {t(item.evidenceNote)}
                        </p>
                        {aiExplanations[item.id] && (
                          <div className="mt-3 rounded-lg border border-forest/20 bg-mint p-3 dark:border-line dark:bg-surface">
                            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-forest">
                              {t('AI-enhanced explanation')}
                            </p>
                            <p className="mt-1 text-sm leading-6 text-muted">
                              {aiExplanations[item.id]}
                            </p>
                          </div>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="mt-6">
                <IndoorChecklist
                  date={getChecklistDate(now)}
                  items={plan.checklist}
                  key={getChecklistDate(now)}
                />
              </div>

              <section
                aria-labelledby="indoor-limitations-title"
                className="mt-5 rounded-2xl border border-line bg-surface p-5"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300"
                  />
                  <div>
                    <h2
                      className="font-semibold text-ink"
                      id="indoor-limitations-title"
                    >
                      {t('Data limitations and safety')}
                    </h2>
                    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
                      {plan.dataLimitations.map((limitation) => (
                        <li key={limitation}>{t(limitation)}</li>
                      ))}
                    </ul>
                    <p className="mt-4 inline-flex items-start gap-2 text-sm font-medium leading-6 text-ink">
                      <Check
                        aria-hidden="true"
                        className="mt-1 h-4 w-4 shrink-0 text-forest"
                      />
                      {t(
                        'Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
                      )}
                    </p>
                  </div>
                </div>
              </section>
            </>
          ) : (
            <section
              className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card"
              role="status"
            >
              <h2 className="font-semibold text-ink">
                {t('Add a Family Profile to personalize indoor actions')}
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                {t(
                  'The location and forecast above are available, but household-specific recommendations need details you provide about household members and home resources.',
                )}
              </p>
              <a
                className="focus-ring mt-4 inline-flex rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"
                href="#family-profile"
              >
                {t('Open Family Profile')}
              </a>
            </section>
          )}
        </>
      )}
    </main>
  )
}
