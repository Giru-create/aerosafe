import { useEffect, useMemo, useState } from 'react'
import { useDailyPlan } from '../../hooks/useDailyPlan'
import {
  loadFamilyProfile,
  saveFamilyProfile,
} from '../../services/profileStorage'
import { assessFamilyRisk } from '../../utils/riskEngine'
import type { AirQualitySnapshot } from '../../types/airQuality'
import { DailyPlanCard } from './DailyPlanCard'
import { PlanTimeline } from './PlanTimeline'
import { IndoorActions } from './IndoorActions'
import { SustainableAlternatives } from './SustainableAlternatives'
import { ImpactSummary } from './ImpactSummary'
import { useAccessibility } from '../../contexts/AccessibilityContext'

type Props = {
  snapshot: AirQualitySnapshot | null
  onPlanChange?: (plan: ReturnType<typeof useDailyPlan>['plan']) => void
}

export function DailyPlanPage({ snapshot, onPlanChange }: Props) {
  const { settings, t } = useAccessibility()
  const { plan, isLoading, error, generate, retry } = useDailyPlan()
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [profile, setProfile] = useState(() => loadFamilyProfile())
  const risk = useMemo(
    () => (profile ? assessFamilyRisk(snapshot, profile) : null),
    [profile, snapshot],
  )

  useEffect(() => {
    onPlanChange?.(plan)
  }, [onPlanChange, plan])

  useEffect(() => {
    if (
      !snapshot ||
      !profile ||
      !profile.aiDataSharingAcknowledged ||
      !risk ||
      plan
    )
      return
    void generate({
      language: settings.language,
      location: {
        name: snapshot.locationName,
        country: snapshot.country,
        latitude: snapshot.latitude,
        longitude: snapshot.longitude,
        timezone: snapshot.timezone,
      },
      currentDateTime: new Date().toISOString(),
      airQuality: snapshot,
      forecast: snapshot.forecast,
      familyProfile: profile,
    })
  }, [snapshot, profile, plan, generate, risk, settings.language])

  function regenerate() {
    if (!snapshot || !profile || !profile.aiDataSharingAcknowledged || !risk)
      return
    void generate({
      language: settings.language,
      location: {
        name: snapshot.locationName,
        country: snapshot.country,
        latitude: snapshot.latitude,
        longitude: snapshot.longitude,
        timezone: snapshot.timezone,
      },
      currentDateTime: new Date().toISOString(),
      airQuality: snapshot,
      forecast: snapshot.forecast,
      familyProfile: profile,
    })
  }

  async function copyPlan() {
    if (!plan) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(plan, null, 2))
      setCopied(true)
      setCopyError(null)
    } catch {
      setCopyError(
        t(
          'Clipboard access is unavailable. You can still review the plan on this page.',
        ),
      )
    }
  }

  if (!snapshot) {
    return (
      <main
        className="min-w-0"
        data-page-route="daily-plan"
        id="main-content"
        tabIndex={-1}
      >
        <h1 className="font-display text-3xl font-semibold text-ink">
          {t('Daily Smog Plan')}
        </h1>
        <p className="mt-3 rounded-2xl border border-line bg-surface p-5 text-sm text-muted">
          {t(
            'Choose a location first so the plan has current and forecast air-quality context.',
          )}
        </p>
      </main>
    )
  }
  if (!profile) {
    return (
      <main
        className="min-w-0"
        data-page-route="daily-plan"
        id="main-content"
        tabIndex={-1}
      >
        <h1 className="font-display text-3xl font-semibold text-ink">
          {t('Daily Smog Plan')}
        </h1>
        <p className="mt-3 rounded-2xl border border-line bg-surface p-5 text-sm text-muted">
          <a
            className="focus-ring inline-flex min-h-11 items-center font-semibold text-forest underline"
            href="#family-profile"
          >
            {t('Create a Family Profile')}
          </a>{' '}
          {t('Create a family profile to personalize the 24-hour plan.')}
        </p>
      </main>
    )
  }
  if (!profile.aiDataSharingAcknowledged) {
    return (
      <main
        className="min-w-0"
        data-page-route="daily-plan"
        id="main-content"
        tabIndex={-1}
      >
        <h1 className="font-display text-3xl font-semibold text-ink">
          {t('Daily Smog Plan')}
        </h1>
        <section className="mt-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="font-semibold text-ink">
            {t('Choose whether to use Gemini')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            {t(
              'To generate a plan, AeroSafe sends the air-quality snapshot and forecast, household age groups and selected conditions, outdoor exposure, routine, home resources, preferences, and risk assessment to the AeroSafe server and Google Gemini. Member names and IDs are removed first. Your saved profile remains on this device unless you choose to generate a plan.',
            )}
          </p>
          <p className="mt-2 text-sm text-muted">
            {t(
              'AI-generated suggestions may be incomplete. AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
            )}
          </p>
          <button
            className="focus-ring mt-4 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white"
            onClick={() => {
              const accepted = { ...profile, aiDataSharingAcknowledged: true }
              if (saveFamilyProfile(accepted)) setProfile(accepted)
            }}
            type="button"
          >
            {t('Continue and send plan context')}
          </button>
        </section>
      </main>
    )
  }
  if (isLoading) {
    return (
      <main
        aria-busy="true"
        aria-label={t('Generating daily plan')}
        className="animate-pulse rounded-2xl border border-line bg-surface p-6"
        data-page-route="daily-plan"
        id="main-content"
        role="status"
        tabIndex={-1}
      >
        <div className="h-6 w-2/3 rounded bg-line" />
        <div className="mt-4 h-28 rounded-xl bg-canvas" />
        <span className="sr-only">{t('Generating your daily smog plan')}</span>
      </main>
    )
  }
  if (error && !plan) {
    return (
      <main data-page-route="daily-plan" id="main-content" tabIndex={-1}>
        <h1 className="font-display text-3xl font-semibold text-ink">
          {t('Daily Smog Plan')}
        </h1>
        <div
          className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900"
          role="alert"
        >
          <p>{error}</p>
          <button
            className="focus-ring mt-3 rounded-lg border border-current px-3 py-2 text-sm font-semibold"
            onClick={retry}
            type="button"
          >
            {t('Retry')}
          </button>
        </div>
      </main>
    )
  }
  if (!plan)
    return (
      <main data-page-route="daily-plan" id="main-content" tabIndex={-1}>
        <p className="text-sm text-muted">{t('No plan is available yet.')}</p>
      </main>
    )

  return (
    <main
      className="min-w-0"
      data-daily-plan
      data-page-route="daily-plan"
      id="main-content"
      tabIndex={-1}
    >
      <DailyPlanCard
        copied={copied}
        language={settings.language}
        onCopy={() => void copyPlan()}
        onRegenerate={regenerate}
        plan={plan}
        snapshot={snapshot}
      />
      {error && (
        <p
          className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
          role="status"
        >
          {t(
            'The plan could not be generated. Showing a rule-based fallback plan.',
          )}
        </p>
      )}
      {copyError && (
        <p className="mt-3 text-sm text-red-800" role="status">
          {copyError}
        </p>
      )}
      <p className="mt-4 rounded-xl border border-line bg-surface p-3 text-xs leading-5 text-muted">
        {t(
          'AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
        )}
      </p>
      <PlanTimeline
        items={plan.dailySchedule}
        language={settings.language}
        snapshot={snapshot}
      />
      <ImpactSummary
        items={plan.dailySchedule}
        profile={profile}
        snapshot={snapshot}
      />
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <IndoorActions items={plan.indoorActions} />
        <SustainableAlternatives items={plan.sustainableAlternatives} />
      </div>
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/30">
          <h2 className="font-semibold text-ink">{t('Health warnings')}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
            {plan.healthWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold text-ink">{t('Data limitations')}</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">
            {plan.dataLimitations.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  )
}
