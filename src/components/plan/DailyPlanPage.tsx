import { useCallback, useEffect, useMemo, useState } from 'react'
import { useDailyPlan } from '../../hooks/useDailyPlan'
import { loadFamilyProfile, saveFamilyProfile } from '../../services/profileStorage'
import { assessFamilyRisk } from '../../utils/riskEngine'
import type { AirQualitySnapshot } from '../../types/airQuality'
import { useAccessibility } from '../../contexts/AccessibilityContext'
import { DailyPlanCard } from './DailyPlanCard'
import { PlanTimeline } from './PlanTimeline'
import { IndoorActions } from './IndoorActions'
import { SustainableAlternatives } from './SustainableAlternatives'
import { ImpactSummary } from './ImpactSummary'
import { DailyPlanEmptyState, DailyPlanLoading } from './DailyPlanStates'

type Props = {
  snapshot: AirQualitySnapshot | null
  onPlanChange?: (plan: ReturnType<typeof useDailyPlan>['plan']) => void
}

export function DailyPlanPage({ snapshot, onPlanChange }: Props) {
  const { settings, t } = useAccessibility()
  const model = useDailyPlan()
  const { plan: generatedPlan, generate } = model
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [profile, setProfile] = useState(() => loadFamilyProfile())
  const risk = useMemo(() => profile ? assessFamilyRisk(snapshot, profile) : null, [profile, snapshot])

  const context = useCallback(() => snapshot && profile ? {
    language: settings.language,
    location: { name: snapshot.locationName, country: snapshot.country, latitude: snapshot.latitude, longitude: snapshot.longitude, timezone: snapshot.timezone },
    currentDateTime: new Date().toISOString(),
    airQuality: snapshot,
    forecast: snapshot.forecast,
    familyProfile: profile,
  } : null, [snapshot, profile, settings.language])

  useEffect(() => { onPlanChange?.(generatedPlan) }, [onPlanChange, generatedPlan])
  useEffect(() => {
    if (!snapshot || !profile || !profile.aiDataSharingAcknowledged || !risk || generatedPlan) return
    const nextContext = context()
    if (nextContext) void generate(nextContext)
  }, [snapshot, profile, generatedPlan, generate, risk, context])

  function regenerate() {
    const nextContext = context()
    if (!nextContext) return
    void model.generate(nextContext)
  }

  async function copyPlan() {
    if (!model.plan) return
    try {
      await navigator.clipboard.writeText(JSON.stringify(model.plan, null, 2))
      setCopied(true)
      setCopyError(null)
    } catch {
      setCopyError(t('Clipboard access is unavailable. You can still review the plan on this page.'))
    }
  }

  if (!snapshot) return <DailyPlanEmptyState title={t('Daily Smog Plan')}><p className="mt-3 rounded-2xl border border-line bg-surface p-5 text-sm text-muted">{t('Choose a location first so the plan has current and forecast air-quality context.')}</p></DailyPlanEmptyState>
  if (!profile) return (
    <DailyPlanEmptyState title={t('Daily Smog Plan')}>
      <p className="mt-3 rounded-2xl border border-line bg-surface p-5 text-sm text-muted">
        <a className="focus-ring inline-flex min-h-11 items-center font-semibold text-forest underline" href="#family-profile">{t('Create a Family Profile')}</a>{' '}
        {t('Create a family profile to personalize the 24-hour plan.')}
      </p>
    </DailyPlanEmptyState>
  )
  if (!profile.aiDataSharingAcknowledged) return (
    <DailyPlanEmptyState title={t('Daily Smog Plan')}>
      <section className="mt-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
        <h2 className="font-semibold text-ink">{t('Choose whether to use Gemini')}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">{t('To generate a plan, AeroSafe sends the air-quality snapshot and forecast, household age groups and selected conditions, outdoor exposure, routine, home resources, preferences, and risk assessment to the AeroSafe server and Google Gemini. Member names and IDs are removed first. Your saved profile remains on this device unless you choose to generate a plan.')}</p>
        <p className="mt-2 text-sm text-muted">{t('AI-generated suggestions may be incomplete. AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.')}</p>
        <button className="focus-ring mt-4 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white" onClick={() => { const accepted = { ...profile, aiDataSharingAcknowledged: true }; if (saveFamilyProfile(accepted)) setProfile(accepted) }} type="button">{t('Continue and send plan context')}</button>
      </section>
    </DailyPlanEmptyState>
  )
  if (model.isLoading) return <DailyPlanLoading label={t('Generating your daily smog plan')} />
  if (model.error && !model.plan) return (
    <DailyPlanEmptyState title={t('Daily Smog Plan')}>
      <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900" role="alert"><p>{model.error}</p><button className="focus-ring mt-3 rounded-lg border border-current px-3 py-2 text-sm font-semibold" onClick={model.retry} type="button">{t('Retry')}</button></div>
    </DailyPlanEmptyState>
  )
  if (!model.plan) return <DailyPlanEmptyState title={''}><p className="text-sm text-muted">{t('No plan is available yet.')}</p></DailyPlanEmptyState>

  const plan = model.plan
  return (
    <main className="min-w-0" data-daily-plan data-page-route="daily-plan" id="main-content" tabIndex={-1}>
      <DailyPlanCard copied={copied} language={settings.language} onCopy={() => void copyPlan()} onRegenerate={regenerate} plan={plan} snapshot={snapshot} />
      {model.error && <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">{t('The plan could not be generated. Showing a rule-based fallback plan.')}</p>}
      {copyError && <p className="mt-3 text-sm text-red-800" role="status">{copyError}</p>}
      <p className="mt-4 rounded-xl border border-line bg-surface p-3 text-xs leading-5 text-muted">{t('AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.')}</p>
      <PlanTimeline items={plan.dailySchedule} language={settings.language} snapshot={snapshot} />
      <ImpactSummary items={plan.dailySchedule} profile={profile} snapshot={snapshot} />
      <div className="mt-5 grid gap-5 lg:grid-cols-2"><IndoorActions items={plan.indoorActions} /><SustainableAlternatives items={plan.sustainableAlternatives} /></div>
      <section className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-semibold text-ink">{t('Health warnings')}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">{plan.healthWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>
        <div className="rounded-2xl border border-line bg-surface p-5"><h2 className="font-semibold text-ink">{t('Data limitations')}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">{plan.dataLimitations.map((limit) => <li key={limit}>{limit}</li>)}</ul></div>
      </section>
    </main>
  )
}
