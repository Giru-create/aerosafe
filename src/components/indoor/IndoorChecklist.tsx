import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type {
  IndoorChecklistItem,
  IndoorChecklistState,
} from '../../types/indoorCoach'
import {
  loadIndoorChecklistState,
  saveIndoorChecklistState,
  toggleChecklistCompletion,
  toggleChecklistVisibility,
} from '../../services/indoorChecklist'
import { useAccessibility } from '../../contexts/AccessibilityContext'

type Props = {
  items: IndoorChecklistItem[]
  date: string
}

export function IndoorChecklist({ items, date }: Props) {
  const { t } = useAccessibility()
  const [state, setState] = useState<IndoorChecklistState>(() =>
    loadIndoorChecklistState(date),
  )
  const [showHidden, setShowHidden] = useState(false)
  const [storageError, setStorageError] = useState(false)

  const hidden = new Set(state.hiddenIds)
  const checked = new Set(state.checkedIds)
  const visibleItems = items.filter((item) => !hidden.has(item.id))
  const hiddenItems = items.filter((item) => hidden.has(item.id))
  const completedCount = visibleItems.filter((item) =>
    checked.has(item.id),
  ).length

  function commitState(next: IndoorChecklistState) {
    setState(next)
    setStorageError(!saveIndoorChecklistState(next))
  }

  function toggleChecked(id: IndoorChecklistItem['id']) {
    commitState(toggleChecklistCompletion(state, id))
  }

  function toggleHidden(id: IndoorChecklistItem['id']) {
    commitState(toggleChecklistVisibility(state, id))
  }

  return (
    <section
      aria-labelledby="indoor-checklist-title"
      className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.13em] text-forest">
            {t('Small steps for today')}
          </p>
          <h2
            className="mt-1 font-display text-xl font-semibold text-ink"
            id="indoor-checklist-title"
          >
            {t('Daily indoor checklist')}
          </h2>
        </div>
        <span className="rounded-full bg-canvas px-3 py-1.5 text-xs font-medium text-muted">
          {completedCount} {t('of')} {visibleItems.length} {t('complete')}
        </span>
      </div>
      <progress
        aria-label={t('Daily checklist completion')}
        className="mt-4 h-2 w-full accent-forest"
        max={Math.max(visibleItems.length, 1)}
        value={completedCount}
      />
      <ul className="mt-4 divide-y divide-line">
        {visibleItems.map((item) => (
          <li
            className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
            key={item.id}
          >
            <input
              checked={checked.has(item.id)}
              className="focus-ring mt-0.5 h-5 w-5 shrink-0 rounded border-line accent-forest"
              id={`indoor-check-${item.id}`}
              onChange={() => toggleChecked(item.id)}
              type="checkbox"
            />
            <label
              className={`min-w-0 flex-1 cursor-pointer text-sm leading-6 ${
                checked.has(item.id) ? 'text-muted line-through' : 'text-ink'
              }`}
              htmlFor={`indoor-check-${item.id}`}
            >
              {item.label}
            </label>
            <button
              aria-label={`${t('Hide checklist action')}: ${item.label}`}
              className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
              onClick={() => toggleHidden(item.id)}
              title={t('Hide this action')}
              type="button"
            >
              <EyeOff aria-hidden="true" className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {visibleItems.length === 0 && (
        <p className="mt-4 rounded-xl bg-canvas p-3 text-sm text-muted">
          {t(
            'All checklist actions are hidden. Restore any that apply to your home.',
          )}
        </p>
      )}
      {hiddenItems.length > 0 && (
        <div className="mt-4 border-t border-line pt-4">
          <button
            aria-expanded={showHidden}
            className="focus-ring inline-flex items-center gap-2 rounded-lg text-sm font-semibold text-forest hover:text-forest-deep"
            onClick={() => setShowHidden((value) => !value)}
            type="button"
          >
            <Eye aria-hidden="true" className="h-4 w-4" />
            {showHidden
              ? t('Hide unapplied actions')
              : `${t('Show')} ${hiddenItems.length} ${t('hidden actions')}`}
          </button>
          {showHidden && (
            <ul className="mt-3 space-y-2">
              {hiddenItems.map((item) => (
                <li
                  className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-3 py-2.5"
                  key={item.id}
                >
                  <span className="text-sm text-muted">{item.label}</span>
                  <button
                    className="focus-ring shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-forest hover:bg-surface"
                    onClick={() => toggleHidden(item.id)}
                    type="button"
                  >
                    {t('Restore')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-muted">
        {t(
          'Completion is saved in this browser for today and resets when the local date changes.',
        )}
      </p>
      {storageError && (
        <p
          className="mt-2 text-xs text-amber-800 dark:text-amber-200"
          role="status"
        >
          {t(
            'Browser storage is unavailable, so checklist changes may not persist.',
          )}
        </p>
      )}
    </section>
  )
}
