import { AlertTriangle, Sparkles } from 'lucide-react'
import type { SustainablePlan } from '../../types/sustainableAlternatives'
import type { AirQualitySnapshot } from '../../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../../types/profile'
import { CommunityAdvisory } from './CommunityAdvisory'
import { feasibilityText, formatForecastTime, impactText } from './alternativesHelpers'
import { isCurrentOutdoorAirPoor } from '../../utils/sustainableAlternatives'
import { AlternativesRoutineComparison } from './AlternativesRoutineComparison'

export function AlternativesPlanResults({
  plan, snapshot, profile, risk, t, locale, isExplaining, explanationMessage, explanations, onExplain,
}: {
  plan: SustainablePlan
  snapshot: AirQualitySnapshot
  profile: FamilyProfile | null
  risk: RiskAssessment | null
  t: (text: string) => string
  locale: string
  isExplaining: boolean
  explanationMessage: string | null
  explanations: Record<string, string>
  onExplain: () => void
}) {
  return (
    <>
      <section aria-label={t('Plan summary')} className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          [t('Overall feasibility'), t(feasibilityText(plan.overallFeasibility)), t('Based on selected options and supplied context.')],
          [t('Estimated travel impact'), plan.estimatedImpact.estimatedCO2SavedKg === null ? t('Not estimated') : `~${plan.estimatedImpact.estimatedCO2SavedKg} kg CO₂e`, t('Approximate one-day comparison, when inputs allow.')],
          [t('Input confidence'), `${plan.confidenceScore}/100`, t('Not a measure of recommendation effectiveness.')],
        ].map(([label, value, note]) => (
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card" key={label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-2 text-xl font-semibold text-ink">{value}</p>
            <p className="mt-1 text-xs text-muted">{note}</p>
          </div>
        ))}
      </section>
      <section aria-labelledby="outdoor-window-title" className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card">
        <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">{t('Forecast-based · next 24 hours')}</p>
        <h2 className="mt-1 font-display text-xl font-semibold text-ink" id="outdoor-window-title">{t('Best available outdoor window')}</h2>
        {plan.safeOutdoorWindow ? (
          <>
            <p className="mt-3 text-sm font-semibold text-ink">{formatForecastTime(plan.safeOutdoorWindow.start, snapshot.timezone, locale)} – {formatForecastTime(plan.safeOutdoorWindow.end, snapshot.timezone, locale)}</p>
            <p className="mt-2 text-sm text-muted">{t('Forecast PM2.5')}: {plan.safeOutdoorWindow.pm2_5 ?? t('unavailable')} · {t('AQI')}: {plan.safeOutdoorWindow.aqi ?? t('unavailable')}{plan.safeOutdoorWindow.category ? ` (${plan.safeOutdoorWindow.category})` : ''}</p>
            {isCurrentOutdoorAirPoor(snapshot) && <p className="mt-3 flex gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900" role="alert"><AlertTriangle aria-hidden="true" className="mt-1 h-4 w-4" />{t('Current conditions are poor. Do not walk or cycle now; this future forecast period is not a safety guarantee. Prefer an indoor or motorized option unless conditions at the time and official local advisories allow outdoor activity.')}</p>}
            <p className="mt-3 text-sm leading-6 text-muted">{plan.safeOutdoorWindow.reason}</p>
          </>
        ) : <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">{t('No acceptable outdoor window was identified from live forecast data. Avoid optional outdoor walking, cycling, and exercise; consider an indoor alternative or postponing, and follow official local advisories.')}</p>}
      </section>
      <AlternativesRoutineComparison plan={plan} t={t} />
      <section aria-labelledby="recommendations-title" className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-ink" id="recommendations-title">{t('Alternatives for today')}</h2>
          {profile?.aiDataSharingAcknowledged && risk ? (
            <button className="focus-ring min-h-11 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={isExplaining} onClick={onExplain} type="button"><Sparkles aria-hidden="true" className="mr-2 inline h-4 w-4" />{isExplaining ? t('Explaining…') : t('Explain my low-emission plan')}</button>
          ) : <p className="text-xs text-muted">{t('AI explanation unavailable unless optional AI-sharing consent is enabled in your profile.')}</p>}
        </div>
        {explanationMessage && <p className="mb-3 rounded-xl border border-line bg-surface p-3 text-sm text-muted" role="status">{explanationMessage}</p>}
        <ul className="grid gap-4 lg:grid-cols-2">{plan.recommendations.map((item) => (
          <li className={`rounded-2xl border bg-surface p-5 shadow-card ${item.exposureImpact === 'unsafe' ? 'border-red-300' : 'border-line'}`} key={item.id}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{t(item.category)}</p>
            <h3 className="mt-1 font-semibold text-ink">{t(item.title)}</h3>
            <p className="mt-3 text-sm leading-6 text-ink">{item.action}</p>
            {item.exposureImpact === 'unsafe' && <p className="mt-3 flex gap-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-900"><AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4" />{t('Outdoor walking, cycling, or exercise is not recommended by this plan; use an indoor option, reschedule, or choose a feasible motorized alternative.')}</p>}
            <p className="mt-3 text-xs text-muted">{t('Exposure')}: {t(impactText(item.exposureImpact))} · {t('Emissions')}: {t(impactText(item.emissionImpact))} · {t('Feasibility')}: {t(item.feasibility)}</p>
            {explanations[item.id] && <p className="mt-3 rounded-lg border border-forest/20 bg-canvas p-3 text-sm text-muted"><span className="font-semibold text-forest">{t('AI-enhanced explanation')}: </span>{explanations[item.id]}</p>}
            <details className="mt-3 rounded-xl border border-line bg-canvas p-3 text-sm"><summary className="focus-ring cursor-pointer font-semibold text-forest">{t('Why this recommendation?')}</summary><p className="mt-2 text-muted">{item.whyItHelps}</p><p className="mt-2 text-muted">{t('Tradeoffs')}: {t(item.tradeoffs)}</p></details>
          </li>
        ))}</ul>
      </section>
      <CommunityAdvisory actions={plan.communityActions} snapshot={snapshot} />
      <section aria-labelledby="impact-transparency-title" className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-5"><h2 className="font-semibold text-ink" id="impact-transparency-title">{t('Impact assumptions')}</h2><p className="mt-2 text-sm leading-6 text-muted">{t(plan.estimatedImpact.emissionAssumptions)}</p><p className="mt-3 text-sm leading-6 text-muted">{t(plan.estimatedImpact.exposureSummary)}</p></div>
        <div className="rounded-2xl border border-line bg-surface p-5"><h2 className="font-semibold text-ink">{t('Data limitations')}</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted">{plan.dataLimitations.map((item) => <li key={item}>{t(item)}</li>)}</ul></div>
      </section>
    </>
  )
}
