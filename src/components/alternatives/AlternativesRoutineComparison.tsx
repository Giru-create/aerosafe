import type { SustainablePlan } from '../../types/sustainableAlternatives'

export function AlternativesRoutineComparison({
  plan,
  t,
}: {
  plan: SustainablePlan
  t: (text: string) => string
}) {
  const routine = plan.routineComparison
  return (
    <section
      aria-labelledby="routine-comparison-title"
      className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
        {t('Your before-and-after view')}
      </p>
      <h2 className="mt-1 font-display text-xl font-semibold text-ink" id="routine-comparison-title">
        {t('Current routine versus recommended routine')}
      </h2>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {([
          [t('Current routine'), t('Commute mode'), routine.currentCommuteMode, t('Usual commute duration (profile)'), routine.currentCommuteDuration ?? t('Not provided'), t('Reported outdoor commute time'), routine.currentOutdoorMinutes === null ? t('Not provided') : `${routine.currentOutdoorMinutes} ${t('min/day')}`],
          [t('Recommended routine'), t('Commute option'), routine.recommendedCommuteMode, t('Outdoor commute time'), routine.recommendedOutdoorMinutes === null ? t('Cannot estimate') : `${routine.recommendedOutdoorMinutes} ${t('min/day')}`, '', ''],
        ] as const).map(([heading, label1, value1, label2, value2, label3, value3]) => (
          <div className="rounded-xl border border-line bg-canvas p-4" key={heading}>
            <h3 className="font-semibold text-ink">{heading}</h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted">{label1}</dt><dd className="text-right font-medium text-ink">{t(value1)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{label2}</dt><dd className="text-right font-medium text-ink">{t(value2)}</dd></div>
              {label3 && <div className="flex justify-between gap-3"><dt className="text-muted">{label3}</dt><dd className="text-right font-medium text-ink">{t(value3)}</dd></div>}
            </dl>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm leading-6 text-muted">{routine.estimatedExposureChange}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-canvas px-3 py-1.5 text-ink">{routine.estimatedCO2SavedKg === null ? t('CO₂ savings not estimated') : `${t('Approx.')}: ${routine.estimatedCO2SavedKg} kg CO₂e ${t('saved')}`}</span>
        <span className="rounded-full bg-canvas px-3 py-1.5 text-ink">{t('Feasibility')}: {t(routine.feasibility)} · {t('Confidence')}: {t(routine.confidence)}</span>
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">{routine.tradeoffs}</p>
    </section>
  )
}
