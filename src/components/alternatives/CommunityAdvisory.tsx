import { useState } from 'react'
import { Share2, Users } from 'lucide-react'
import type { AirQualitySnapshot } from '../../types/airQuality'
import { useAccessibility } from '../../contexts/AccessibilityContext'

type Props = {
  actions: string[]
  snapshot: AirQualitySnapshot | null
}

/** Provides a page-local community checklist and a privacy-conscious share summary. */
export function CommunityAdvisory({ actions, snapshot }: Props) {
  const { t } = useAccessibility()
  const [completedActions, setCompletedActions] = useState<Set<number>>(
    () => new Set(),
  )
  const [shareMessage, setShareMessage] = useState('')
  const dataStatus = !snapshot
    ? t('Unavailable')
    : snapshot.isDemoData
      ? t('Demo data')
      : t('Live data')
  const pm25 = snapshot?.pollutants.pm2_5.value
  const summary = [
    t('AeroSafe community clean-air checklist'),
    `${t('Data source')}: ${dataStatus}`,
    `${t('AQI')}: ${snapshot?.currentAqi ?? t('Unavailable')} · PM2.5: ${pm25 === null || pm25 === undefined ? t('Unavailable') : `${pm25.toFixed(1)} µg/m³`}`,
    `${t('Community actions')}:`,
    ...actions.map(
      (action, index) =>
        `${completedActions.has(index) ? '[x]' : '[ ]'} ${t(action)}`,
    ),
    t(
      'AeroSafe provides general guidance, not medical advice. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
    ),
  ].join('\n')

  function toggleAction(index: number, checked: boolean) {
    setCompletedActions((current) => {
      const next = new Set(current)
      if (checked) next.add(index)
      else next.delete(index)
      return next
    })
  }

  async function shareSummary() {
    setShareMessage('')
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text: summary })
        setShareMessage(t('Summary shared.'))
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          setShareMessage(t('Sharing was cancelled.'))
          return
        }
      }
    }

    try {
      if (!navigator.clipboard?.writeText) {
        setShareMessage(
          t('Could not share summary. Select and copy the text below.'),
        )
        return
      }
      await navigator.clipboard.writeText(summary)
      setShareMessage(t('Summary copied.'))
    } catch {
      setShareMessage(
        t('Could not share summary. Select and copy the text below.'),
      )
    }
  }

  return (
    <section
      aria-labelledby="community-advisory-title"
      className="mt-5 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2
            className="flex items-center gap-2 font-display text-xl font-semibold text-ink"
            id="community-advisory-title"
          >
            <Users aria-hidden="true" className="h-5 w-5 text-forest" />
            {t('Community Advisory')}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            {t(
              'Checklist selections stay only in this page and are not sent to AeroSafe.',
            )}
          </p>
        </div>
        <button
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-canvas px-4 py-2 text-sm font-semibold text-ink"
          onClick={() => void shareSummary()}
          type="button"
        >
          <Share2 aria-hidden="true" className="h-4 w-4" />
          {t('Share summary')}
        </button>
      </div>

      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {actions.map((action, index) => (
          <li className="rounded-xl bg-canvas p-3" key={`${index}-${action}`}>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 leading-6 text-ink">
              <input
                checked={completedActions.has(index)}
                className="mt-1 h-5 w-5 shrink-0 accent-forest"
                onChange={(event) => toggleAction(index, event.target.checked)}
                type="checkbox"
              />
              <span>{t(action)}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs leading-5 text-muted">
        {t('Your summary contains no location or family-profile details.')}
      </p>
      <label className="mt-3 grid gap-2 text-sm font-semibold text-ink">
        {t('Summary for sharing')}
        <textarea
          aria-label={t('Summary for sharing')}
          className="focus-ring min-h-36 resize-y rounded-xl border border-line bg-canvas p-3 font-normal leading-6 text-ink"
          readOnly
          rows={7}
          value={summary}
        />
      </label>
      <p
        aria-live="polite"
        className="mt-2 min-h-6 text-sm text-muted"
        role="status"
      >
        {shareMessage}
      </p>
      <p className="text-xs text-muted">
        {t(
          'AeroSafe does not collect or display contact details or exact home addresses for these suggestions.',
        )}
      </p>
    </section>
  )
}
