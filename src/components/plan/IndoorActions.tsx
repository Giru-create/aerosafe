import type { DailyPlan } from '../../server/ai/schemas/dailyPlanSchema'
import { useAccessibility } from '../../contexts/AccessibilityContext'

export function IndoorActions({
  items,
}: {
  items: DailyPlan['indoorActions']
}) {
  const { t } = useAccessibility()
  return (
    <section
      className="rounded-2xl border border-line bg-surface p-5"
      aria-labelledby="indoor-title"
    >
      <h2 className="font-semibold text-ink" id="indoor-title">
        {t('Indoor actions')}
      </h2>
      {items.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {items.map((item, index) => (
            <li
              className="rounded-xl bg-canvas p-3 text-sm"
              key={`${index}-${item.action}`}
            >
              <strong>{t(item.action)}</strong>
              <p className="mt-1 text-muted">{t(item.whenToDoIt)}</p>
              <p className="mt-1 text-muted">{t(item.whyItHelps)}</p>
              <p className="mt-1 text-xs text-muted">
                {t(item.effectiveness)} {t('effectiveness')} ·{' '}
                {t(item.costTier)} {t('cost')} · {t(item.evidenceNote)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">
          {t(
            'No specific indoor actions are available from the supplied information.',
          )}
        </p>
      )}
    </section>
  )
}
