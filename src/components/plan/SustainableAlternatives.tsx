import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { useAccessibility } from '../../contexts/AccessibilityContext'

export function SustainableAlternatives({
  items,
}: {
  items: DailyPlan['sustainableAlternatives']
}) {
  const { t } = useAccessibility()
  return (
    <section
      className="rounded-2xl border border-line bg-surface p-5"
      aria-labelledby="alternatives-title"
    >
      <h2 className="font-semibold text-ink" id="alternatives-title">
        {t('Sustainable alternatives')}
      </h2>
      {items.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {items.map((item, index) => (
            <li
              className="rounded-xl bg-canvas p-3 text-sm"
              key={`${index}-${item.alternative}`}
            >
              <strong>{t(item.alternative)}</strong>
              <p className="mt-1 text-muted">{t(item.estimatedBenefit)}</p>
              <p className="mt-1 text-xs text-muted">
                {t(item.feasibility)} {t('feasibility')} · {t(item.tradeoffs)} ·{' '}
                {t('Best window')}: {t(item.bestTimeWindow)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">
          {t(
            'No sustainable alternative was identified from the supplied preferences.',
          )}
        </p>
      )}
    </section>
  )
}
