import { useMemo, useState } from 'react'
import { Activity, AlertTriangle, Clock3, Leaf, Sparkles } from 'lucide-react'
import type { AirQualitySnapshot, GeoLocation } from '../../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../../types/profile'
import {
  SUSTAINABLE_OPTIONS,
  type Feasibility,
  type ImpactDirection,
  type SustainableOption,
  type SustainablePlan,
} from '../../types/sustainableAlternatives'
import { explainSustainableRecommendations } from '../../services/sustainableExplanation'
import { CommunityAdvisory } from './CommunityAdvisory'
import { useAccessibility } from '../../contexts/AccessibilityContext'
import { preferredOptions } from '../../utils/emissions'
import {
  createSustainablePlan,
  isCurrentOutdoorAirPoor,
} from '../../utils/sustainableAlternatives'

type Props = {
  snapshot: AirQualitySnapshot | null
  location: GeoLocation | null
  profile: FamilyProfile | null
  risk: RiskAssessment | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

const optionLabels: Record<SustainableOption, string> = {
  'public-transport': 'Bus, metro, or train',
  carpool: 'Carpool or shared ride',
  'electric-vehicle': 'Electric vehicle or two-wheeler',
  walking: 'Walking',
  cycling: 'Cycling',
  remote: 'Remote work or class',
}

function optionalNumber(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function formatForecastTime(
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

function feasibilityText(value: Feasibility): string {
  return value
}

function impactText(value: ImpactDirection | 'unsafe'): string {
  switch (value) {
    case 'lower':
      return 'lower'
    case 'higher':
      return 'higher'
    case 'similar':
      return 'similar'
    case 'unsafe':
      return 'unsafe'
    default:
      return 'unknown'
  }
}

function trendPoints(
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

function planContextKey(
  snapshot: AirQualitySnapshot,
  plan: SustainablePlan,
): string {
  return `${snapshot.retrievedAt}:${plan.confidenceScore}:${JSON.stringify(plan.routineComparison)}:${JSON.stringify(plan.recommendations)}`
}

export function SustainableAlternativesPage({
  snapshot: selectedSnapshot,
  location,
  profile,
  risk,
  isLoading,
  error,
  onRetry,
}: Props) {
  const { settings, t } = useAccessibility()
  const locale = settings.language === 'Hindi' ? 'hi-IN' : 'en'
  const snapshot =
    selectedSnapshot &&
    (!location ||
      (selectedSnapshot.latitude === location.latitude &&
        selectedSnapshot.longitude === location.longitude))
      ? selectedSnapshot
      : null
  const [distance, setDistance] = useState('')
  const [outdoorMinutes, setOutdoorMinutes] = useState('')
  const [errandTrips, setErrandTrips] = useState('')
  const [availableOptions, setAvailableOptions] = useState<SustainableOption[]>(
    () => preferredOptions(profile),
  )
  const [hasPlanned, setHasPlanned] = useState(false)
  const [isExplaining, setIsExplaining] = useState(false)
  const [explanationResult, setExplanationResult] = useState<{
    contextKey: string
    explanations: Record<string, string>
    message: string | null
  } | null>(null)

  const plan = useMemo(() => {
    if (!hasPlanned) return null
    return createSustainablePlan({
      snapshot,
      forecast: snapshot?.forecast ?? [],
      profile,
      risk,
      routine: {
        roundTripDistanceKm: optionalNumber(distance),
        commuteOutdoorMinutes: optionalNumber(outdoorMinutes),
        separateErrandTripsToday: optionalNumber(errandTrips),
        availableOptions,
      },
    })
  }, [
    availableOptions,
    distance,
    errandTrips,
    hasPlanned,
    outdoorMinutes,
    profile,
    risk,
    snapshot,
  ])

  const contextKey = snapshot && plan ? planContextKey(snapshot, plan) : ''
  const explanations =
    explanationResult?.contextKey === contextKey
      ? explanationResult.explanations
      : {}
  const explanationMessage =
    explanationResult?.contextKey === contextKey
      ? explanationResult.message
      : null

  function toggleOption(option: SustainableOption) {
    setAvailableOptions((current) =>
      current.includes(option)
        ? current.filter((value) => value !== option)
        : [...current, option],
    )
  }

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
    setExplanationResult({ contextKey, explanations: {}, message: null })
    try {
      const result = await explainSustainableRecommendations({
        snapshot,
        profile,
        risk,
        recommendations: plan.recommendations,
      })
      if (result.isFallback) {
        setExplanationResult({
          contextKey,
          explanations: {},
          message:
            result.message ??
            'AI explanations are unavailable; the rule-based plan remains available.',
        })
      } else {
        setExplanationResult({
          contextKey,
          explanations: Object.fromEntries(
            result.explanations.map(({ id, explanation }) => [id, explanation]),
          ),
          message:
            'AI-enhanced explanations add context only; the rule-based plan is unchanged.',
        })
      }
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : 'The AI explanation service is unavailable.'
      setExplanationResult({
        contextKey,
        explanations: {},
        message: `${message} Rule-based recommendations remain available.`,
      })
    } finally {
      setIsExplaining(false)
    }
  }

  return (
    <main
      aria-labelledby="alternatives-page-title"
      className="min-w-0"
      data-page-route="alternatives"
      id="main-content"
      tabIndex={-1}
    >
      <header className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-forest">
          {t('Lower-emission choices, grounded in your day')}
        </p>
        <h1
          className="mt-2 font-display text-3xl font-semibold tracking-[-0.05em] text-ink sm:text-[2.4rem]"
          id="alternatives-page-title"
        >
          {t('Sustainable Alternatives')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">
          {t(
            'Compare practical travel and routine options while keeping outdoor air-quality conditions in view.',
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
          aria-label={t('Loading air-quality context')}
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
              ? t('The displayed readings are demo data.')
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
          <h2 className="font-semibold text-ink">
            {error
              ? t('Air-quality data could not be loaded')
              : t('Choose a location to get started')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            {t(
              'Search for a location to see the current outdoor-air context and forecast. Without live context, AeroSafe will not recommend outdoor walking, cycling, or exercise.',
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
        </section>
      )}

      {snapshot && (
        <>
          <section
            aria-label={t('Current and forecast air quality')}
            className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"
          >
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Activity
                    aria-hidden="true"
                    className="h-4 w-4 text-forest"
                  />
                  {t('Outdoor air now')}
                </h2>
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
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-canvas p-3">
                  <p className="text-xs text-muted">PM2.5</p>
                  <p className="mt-1 text-xl font-semibold text-ink">
                    {snapshot.pollutants.pm2_5.value === null
                      ? t('Unavailable')
                      : `${snapshot.pollutants.pm2_5.value} ${snapshot.pollutants.pm2_5.unit}`}
                  </p>
                </div>
                <div className="rounded-xl bg-canvas p-3">
                  <p className="text-xs text-muted">AQI</p>
                  <p className="mt-1 text-xl font-semibold text-ink">
                    {snapshot.currentAqi ?? t('Unavailable')}
                  </p>
                  <p className="text-xs text-muted">
                    {snapshot.currentAqi === null
                      ? t('Category unavailable')
                      : t(snapshot.category)}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-5 text-muted">
                {t('User-provided routine and profile')}:{' '}
                {profile ? t('available') : t('not provided')} ·{' '}
                {t('Household risk context')}:{' '}
                {risk?.level ? t(risk.level) : t('not available')}
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Clock3 aria-hidden="true" className="h-4 w-4 text-forest" />
                {t('Next 24-hour PM2.5 / AQI trend')}
              </div>
              <p className="mt-2 text-sm font-semibold text-ink">
                {t('Forecast PM2.5 is')}{' '}
                {t(
                  snapshot.trend === 'improving'
                    ? 'Trending lower'
                    : snapshot.trend === 'worsening'
                      ? 'Trending higher'
                      : 'Broadly stable',
                )}
                .
              </p>
              {trendPoints(snapshot).length > 0 ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[380px] text-left text-xs">
                    <caption className="sr-only">
                      {t('Available forecast points during the next 24 hours')}
                    </caption>
                    <thead>
                      <tr className="border-b border-line text-muted">
                        <th className="pb-2 pr-3 font-medium">
                          {t('Forecast time')}
                        </th>
                        <th className="pb-2 pr-3 font-medium">PM2.5</th>
                        <th className="pb-2 font-medium">AQI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trendPoints(snapshot)
                        .filter(
                          (_, index) =>
                            index % 4 === 0 ||
                            index === trendPoints(snapshot).length - 1,
                        )
                        .map((point) => (
                          <tr
                            className="border-b border-line/70 text-ink last:border-0"
                            key={point.time}
                          >
                            <td className="py-2 pr-3">
                              {formatForecastTime(
                                point.time.slice(0, 16),
                                snapshot.timezone,
                                locale,
                              )}
                            </td>
                            <td className="py-2 pr-3">
                              {point.pm2_5 === null
                                ? t('Unavailable')
                                : `${point.pm2_5} µg/m³`}
                            </td>
                            <td className="py-2">
                              {point.usAqi ??
                                point.europeanAqi ??
                                t('Unavailable')}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted">
                  {t(
                    'No usable forecast points are available. Outdoor activity will not be recommended.',
                  )}
                </p>
              )}
              <p className="mt-3 text-xs leading-5 text-muted">
                {t(
                  'Forecast estimates, not route-level or personal exposure measurements. Follow local official advisories.',
                )}
              </p>
            </div>
          </section>

          <section
            aria-labelledby="plan-flow-title"
            className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mint text-forest">
                <Leaf aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
                  {t('A few optional details improve estimates')}
                </p>
                <h2
                  className="mt-1 font-display text-xl font-semibold text-ink"
                  id="plan-flow-title"
                >
                  {t('Plan my low-emission day')}
                </h2>
                <p className="mt-1 text-sm leading-6 text-muted">
                  {t(
                    'These values stay in this page session and are not saved. Leave fields blank if you do not know them.',
                  )}
                </p>
              </div>
            </div>
            <form
              className="mt-5"
              onSubmit={(event) => {
                event.preventDefault()
                setHasPlanned(true)
              }}
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-sm font-medium text-ink">
                  {t('Round-trip commute distance (km), optional')}
                  <input
                    className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm"
                    max="1000"
                    min="0.1"
                    onChange={(event) => setDistance(event.target.value)}
                    placeholder={t('e.g. 10')}
                    step="0.1"
                    type="number"
                    value={distance}
                  />
                </label>
                <label className="text-sm font-medium text-ink">
                  {t('Outdoor commute minutes per day, optional')}
                  <input
                    className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm"
                    max="960"
                    min="0"
                    onChange={(event) => setOutdoorMinutes(event.target.value)}
                    placeholder={t('e.g. 30')}
                    step="1"
                    type="number"
                    value={outdoorMinutes}
                  />
                </label>
                <label className="text-sm font-medium text-ink">
                  {t('Separate local trips today, optional')}
                  <input
                    className="mt-1.5 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm"
                    max="20"
                    min="1"
                    onChange={(event) => setErrandTrips(event.target.value)}
                    placeholder={t('e.g. 3')}
                    step="1"
                    type="number"
                    value={errandTrips}
                  />
                </label>
              </div>
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold text-ink">
                  {t('Which options are available to you today?')}
                </legend>
                <p className="mt-1 text-xs text-muted">
                  {t(
                    'Select only options you know are feasible; this list is not a claim that services exist nearby.',
                  )}
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {SUSTAINABLE_OPTIONS.map((option) => (
                    <label
                      className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink"
                      key={option}
                    >
                      <input
                        checked={availableOptions.includes(option)}
                        className="h-4 w-4 accent-forest"
                        onChange={() => toggleOption(option)}
                        type="checkbox"
                      />
                      {t(optionLabels[option])}
                    </label>
                  ))}
                </div>
              </fieldset>
              <button
                className="focus-ring mt-5 min-h-11 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white"
                type="submit"
              >
                {hasPlanned
                  ? t('Update my plan')
                  : t('Plan my low-emission day')}
              </button>
            </form>
          </section>

          {plan && (
            <>
              <section
                aria-label={t('Plan summary')}
                className="mt-5 grid gap-4 sm:grid-cols-3"
              >
                <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('Overall feasibility')}
                  </p>
                  <p className="mt-2 text-xl font-semibold capitalize text-ink">
                    {t(feasibilityText(plan.overallFeasibility))}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {t('Based on selected options and supplied context.')}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('Estimated travel impact')}
                  </p>
                  <p className="mt-2 text-xl font-semibold text-ink">
                    {plan.estimatedImpact.estimatedCO2SavedKg === null
                      ? t('Not estimated')
                      : `~${plan.estimatedImpact.estimatedCO2SavedKg} kg CO₂e`}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {t('Approximate one-day comparison, when inputs allow.')}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {t('Input confidence')}
                  </p>
                  <p className="mt-2 text-xl font-semibold text-ink">
                    {plan.confidenceScore}/100
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {t('Not a measure of recommendation effectiveness.')}
                  </p>
                </div>
              </section>

              <section
                aria-labelledby="outdoor-window-title"
                className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
                  {t('Forecast-based · next 24 hours')}
                </p>
                <h2
                  className="mt-1 font-display text-xl font-semibold text-ink"
                  id="outdoor-window-title"
                >
                  {t('Best available outdoor window')}
                </h2>
                {plan.safeOutdoorWindow ? (
                  <>
                    <p className="mt-3 text-sm font-semibold text-ink">
                      {formatForecastTime(
                        plan.safeOutdoorWindow.start,
                        snapshot.timezone,
                        locale,
                      )}{' '}
                      –{' '}
                      {formatForecastTime(
                        plan.safeOutdoorWindow.end,
                        snapshot.timezone,
                        locale,
                      )}
                    </p>
                    <p className="mt-2 text-sm text-muted">
                      {t('Forecast PM2.5')}:{' '}
                      {plan.safeOutdoorWindow.pm2_5 === null
                        ? t('unavailable')
                        : `${plan.safeOutdoorWindow.pm2_5} µg/m³`}
                      {' · '}
                      {t('AQI')}:{' '}
                      {plan.safeOutdoorWindow.aqi ?? t('unavailable')}
                      {plan.safeOutdoorWindow.category
                        ? ` (${plan.safeOutdoorWindow.category})`
                        : ''}
                    </p>
                    {isCurrentOutdoorAirPoor(snapshot) && (
                      <p
                        className="mt-3 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold leading-6 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-100"
                        role="alert"
                      >
                        <AlertTriangle
                          aria-hidden="true"
                          className="mt-1 h-4 w-4 shrink-0"
                        />
                        {t(
                          'Current conditions are poor. Do not walk or cycle now; this future forecast period is not a safety guarantee. Prefer an indoor or motorized option unless conditions at the time and official local advisories allow outdoor activity.',
                        )}
                      </p>
                    )}
                    <p className="mt-3 text-sm leading-6 text-muted">
                      {plan.safeOutdoorWindow.reason}
                    </p>
                    <p className="mt-2 text-xs text-muted">
                      {t('Confidence')}: {t(plan.safeOutdoorWindow.confidence)}.{' '}
                      {t('Check current conditions before leaving.')}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-6 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
                    {t(
                      'No acceptable outdoor window was identified from live forecast data. Avoid optional outdoor walking, cycling, and exercise; consider an indoor alternative or postponing, and follow official local advisories.',
                    )}
                  </p>
                )}
              </section>

              <section
                aria-labelledby="routine-comparison-title"
                className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
                  {t('Your before-and-after view')}
                </p>
                <h2
                  className="mt-1 font-display text-xl font-semibold text-ink"
                  id="routine-comparison-title"
                >
                  {t('Current routine versus recommended routine')}
                </h2>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-line bg-canvas p-4">
                    <h3 className="font-semibold text-ink">
                      {t('Current routine')}
                    </h3>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">{t('Commute mode')}</dt>
                        <dd className="text-right font-medium text-ink">
                          {t(plan.routineComparison.currentCommuteMode)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">
                          {t('Usual commute duration (profile)')}
                        </dt>
                        <dd className="text-right font-medium text-ink">
                          {plan.routineComparison.currentCommuteDuration ??
                            t('Not provided')}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">
                          {t('Reported outdoor commute time')}
                        </dt>
                        <dd className="text-right font-medium text-ink">
                          {plan.routineComparison.currentOutdoorMinutes === null
                            ? t('Not provided')
                            : `${plan.routineComparison.currentOutdoorMinutes} ${t('min/day')}`}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <div className="rounded-xl border border-forest/20 bg-mint p-4 dark:bg-canvas">
                    <h3 className="font-semibold text-ink">
                      {t('Recommended routine')}
                    </h3>
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">{t('Commute option')}</dt>
                        <dd className="text-right font-medium text-ink">
                          {t(plan.routineComparison.recommendedCommuteMode)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted">
                          {t('Outdoor commute time')}
                        </dt>
                        <dd className="text-right font-medium text-ink">
                          {plan.routineComparison.recommendedOutdoorMinutes ===
                          null
                            ? t('Cannot estimate')
                            : `${plan.routineComparison.recommendedOutdoorMinutes} ${t('min/day')}`}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-muted">
                  {plan.routineComparison.estimatedExposureChange}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-canvas px-3 py-1.5 text-ink">
                    {plan.routineComparison.estimatedCO2SavedKg === null
                      ? t('CO₂ savings not estimated')
                      : `${t('Approx.')}: ${plan.routineComparison.estimatedCO2SavedKg} kg CO₂e ${t('saved')}`}
                  </span>
                  <span className="rounded-full bg-canvas px-3 py-1.5 text-ink">
                    {plan.routineComparison.tripsCombinedOrAvoided === null
                      ? t('Errand count not provided')
                      : `${plan.routineComparison.tripsCombinedOrAvoided} ${t('separate trip(s) could be avoided')}`}
                  </span>
                  <span className="rounded-full bg-canvas px-3 py-1.5 text-ink">
                    {t('Feasibility')}: {t(plan.routineComparison.feasibility)}
                  </span>
                  <span className="rounded-full bg-canvas px-3 py-1.5 text-ink">
                    {t('Confidence')}: {t(plan.routineComparison.confidence)}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-5 text-muted">
                  {plan.routineComparison.tradeoffs}
                </p>
              </section>

              <section aria-labelledby="recommendations-title" className="mt-8">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
                      {t('Personalized choices')}
                    </p>
                    <h2
                      className="mt-1 font-display text-2xl font-semibold tracking-[-0.04em] text-ink"
                      id="recommendations-title"
                    >
                      {t('Alternatives for today')}
                    </h2>
                  </div>
                  {profile?.aiDataSharingAcknowledged && risk ? (
                    <button
                      className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                      disabled={isExplaining}
                      onClick={() => void explainPlan()}
                      type="button"
                    >
                      <Sparkles aria-hidden="true" className="h-4 w-4" />
                      {isExplaining
                        ? t('Explaining…')
                        : t('Explain my low-emission plan')}
                    </button>
                  ) : (
                    <p className="text-xs text-muted">
                      {t(
                        'AI explanation unavailable unless optional AI-sharing consent is enabled in your profile.',
                      )}
                    </p>
                  )}
                </div>
                {explanationMessage && (
                  <p
                    className="mb-3 rounded-xl border border-line bg-surface p-3 text-sm text-muted"
                    role="status"
                  >
                    {explanationMessage}
                  </p>
                )}
                <ul className="grid gap-4 lg:grid-cols-2">
                  {plan.recommendations.map((item) => (
                    <li
                      className={`rounded-2xl border bg-surface p-5 shadow-card ${item.exposureImpact === 'unsafe' ? 'border-red-300 dark:border-red-900' : 'border-line'}`}
                      key={item.id}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                            {t(item.category)}
                          </p>
                          <h3 className="mt-1 font-semibold text-ink">
                            {t(item.title)}
                          </h3>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${item.exposureImpact === 'unsafe' ? 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100' : 'bg-canvas text-ink'}`}
                        >
                          {t('Exposure')}: {t(impactText(item.exposureImpact))}
                        </span>
                      </div>
                      {item.exposureImpact === 'unsafe' && (
                        <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-900 dark:bg-red-950/40 dark:text-red-100">
                          <AlertTriangle
                            aria-hidden="true"
                            className="mt-0.5 h-4 w-4 shrink-0"
                          />
                          {t(
                            'Outdoor walking, cycling, or exercise is not recommended by this plan; use an indoor option, reschedule, or choose a feasible motorized alternative.',
                          )}
                        </p>
                      )}
                      <p className="mt-3 text-sm leading-6 text-ink">
                        {item.action}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full bg-canvas px-2.5 py-1 text-ink">
                          {t('Emissions')}: {t(impactText(item.emissionImpact))}
                        </span>
                        {item.estimatedCO2SavedKg !== undefined && (
                          <span className="rounded-full bg-canvas px-2.5 py-1 text-ink">
                            {t('Approx.')}: {item.estimatedCO2SavedKg} kg CO₂e /{' '}
                            {t('day')}
                          </span>
                        )}
                        <span className="rounded-full bg-canvas px-2.5 py-1 text-ink">
                          {t('Feasibility')}: {t(item.feasibility)}
                        </span>
                        <span className="rounded-full bg-canvas px-2.5 py-1 text-ink">
                          {t('Cost')}: {t(item.costTier)}
                        </span>
                      </div>
                      <p className="mt-3 text-xs leading-5 text-muted">
                        {t('Best time')}: {t(item.bestTimeWindow)} ·{' '}
                        {t('Confidence')}: {t(item.confidence)}
                      </p>
                      <details className="mt-3 rounded-xl border border-line bg-canvas p-3 text-sm">
                        <summary className="focus-ring cursor-pointer rounded font-semibold text-forest">
                          {t('Why this recommendation?')}
                        </summary>
                        <p className="mt-2 leading-6 text-muted">
                          {item.whyItHelps}
                        </p>
                        <p className="mt-2 leading-6 text-muted">
                          {t('Tradeoffs')}: {t(item.tradeoffs)}
                        </p>
                        {explanations[item.id] && (
                          <p className="mt-3 rounded-lg border border-forest/20 bg-surface p-3 text-muted">
                            <span className="font-semibold text-forest">
                              {t('AI-enhanced explanation')}:{' '}
                            </span>
                            {explanations[item.id]}
                          </p>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
              </section>

              <CommunityAdvisory
                actions={plan.communityActions}
                snapshot={snapshot}
              />

              <section
                aria-labelledby="impact-transparency-title"
                className="mt-5 grid gap-4 lg:grid-cols-2"
              >
                <div className="rounded-2xl border border-line bg-surface p-5">
                  <h2
                    className="font-semibold text-ink"
                    id="impact-transparency-title"
                  >
                    {t('Impact assumptions')}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {t(plan.estimatedImpact.emissionAssumptions)}
                  </p>
                  <p className="mt-3 text-sm leading-6 text-muted">
                    {t(plan.estimatedImpact.exposureSummary)}
                  </p>
                  <p className="mt-3 text-xs leading-5 text-muted">
                    {t(
                      'Approximate estimates are not exact local travel measurements or health outcomes.',
                    )}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-5">
                  <h2 className="font-semibold text-ink">
                    {t('Data limitations')}
                  </h2>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
                    {plan.dataLimitations.map((item) => (
                      <li key={item}>{t(item)}</li>
                    ))}
                  </ul>
                  <p className="mt-3 text-xs text-muted">
                    {t(
                      'Inputs in the planner remain in this browser session; no addresses or contact information are requested.',
                    )}
                  </p>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </main>
  )
}
