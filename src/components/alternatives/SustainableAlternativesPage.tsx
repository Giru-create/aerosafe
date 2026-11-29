import type { AirQualitySnapshot, GeoLocation } from '../../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../../types/profile'
import { useAccessibility } from '../../contexts/AccessibilityContext'
import { useSustainablePlan } from './useSustainablePlan'
import { AlternativesAirContext } from './AlternativesAirContext'
import { AlternativesPlanForm } from './AlternativesPlanForm'
import { AlternativesPlanResults } from './AlternativesPlanResults'

type Props = {
  snapshot: AirQualitySnapshot | null
  location: GeoLocation | null
  profile: FamilyProfile | null
  risk: RiskAssessment | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

export function SustainableAlternativesPage(props: Props) {
  const { settings, t } = useAccessibility()
  const locale = settings.language === 'Hindi' ? 'hi-IN' : 'en'
  const model = useSustainablePlan(props)
  const { snapshot } = model

  return (
    <main aria-labelledby="alternatives-page-title" className="min-w-0" data-page-route="alternatives" id="main-content" tabIndex={-1}>
      <header className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-forest">{t('Lower-emission choices, grounded in your day')}</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.05em] text-ink sm:text-[2.4rem]" id="alternatives-page-title">{t('Sustainable Alternatives')}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">{t('Compare practical travel and routine options while keeping outdoor air-quality conditions in view.')}</p>
      </header>
      <p className="mb-5 rounded-xl border border-line bg-surface p-3 text-xs leading-5 text-muted">{t('AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.')}</p>

      {props.isLoading && !snapshot && (
        <div aria-busy="true" aria-label={t('Loading air-quality context')} className="animate-pulse rounded-2xl border border-line bg-surface p-5" role="status">
          <div className="h-5 w-1/2 rounded bg-line" />
          <div className="mt-4 h-24 rounded-xl bg-canvas" />
          <span className="sr-only">{t('Loading current and forecast air-quality context')}</span>
        </div>
      )}
      {props.error && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role={snapshot ? 'status' : 'alert'}>
          <p>{snapshot?.isDemoData ? t('The displayed readings are demo data.') : t('Live air-quality data could not be retrieved.')}</p>
          <button className="focus-ring rounded-lg border border-current px-3 py-2 text-sm font-semibold" onClick={props.onRetry} type="button">{t('Retry live data')}</button>
        </div>
      )}
      {!snapshot && !props.isLoading && (
        <section className="rounded-2xl border border-line bg-surface p-6 shadow-card" role="status">
          <h2 className="font-semibold text-ink">{props.error ? t('Air-quality data could not be loaded') : t('Choose a location to get started')}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">{t('Search for a location to see the current outdoor-air context and forecast. Without live context, AeroSafe will not recommend outdoor walking, cycling, or exercise.')}</p>
          {props.error && <button className="focus-ring mt-4 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white" onClick={props.onRetry} type="button">{t('Retry')}</button>}
        </section>
      )}
      {snapshot && (
        <>
          <AlternativesAirContext snapshot={snapshot} profile={props.profile} risk={props.risk} t={t} locale={locale} />
          <AlternativesPlanForm
            t={t}
            distance={model.distance}
            outdoorMinutes={model.outdoorMinutes}
            errandTrips={model.errandTrips}
            availableOptions={model.availableOptions}
            hasPlanned={model.hasPlanned}
            setDistance={model.setDistance}
            setOutdoorMinutes={model.setOutdoorMinutes}
            setErrandTrips={model.setErrandTrips}
            toggleOption={model.toggleOption}
            setHasPlanned={model.setHasPlanned}
          />
          {model.plan && (
            <AlternativesPlanResults
              plan={model.plan}
              snapshot={snapshot}
              profile={props.profile}
              risk={props.risk}
              t={t}
              locale={locale}
              isExplaining={model.isExplaining}
              explanationMessage={model.explanationResult?.contextKey === model.contextKey ? model.explanationResult.message : null}
              explanations={model.explanationResult?.contextKey === model.contextKey ? model.explanationResult.explanations : {}}
              onExplain={() => void model.explainPlan()}
            />
          )}
        </>
      )}
    </main>
  )
}
