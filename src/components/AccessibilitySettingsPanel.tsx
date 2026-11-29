import { Settings2 } from 'lucide-react'
import { useAccessibility } from '../contexts/AccessibilityContext'

/** Keyboard-operable disclosure panel for app-wide accessibility preferences. */
export function AccessibilitySettingsPanel() {
  const { settings, updateSettings, t } = useAccessibility()

  return (
    <details className="relative">
      <summary
        aria-label={t('Open accessibility settings')}
        className="focus-ring flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink hover:bg-canvas sm:px-4"
      >
        <Settings2 aria-hidden="true" className="h-[18px] w-[18px]" />
        <span className="hidden sm:inline">{t('Accessibility settings')}</span>
      </summary>
      <fieldset className="absolute right-0 z-40 mt-2 grid w-[min(20rem,calc(100vw-2rem))] gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-ink shadow-lift">
        <legend className="px-1 font-semibold">
          {t('Accessibility settings')}
        </legend>
        <label className="grid gap-1">
          <span>{t('Text size')}</span>
          <select
            className="focus-ring min-h-11 rounded-lg border border-line bg-canvas px-3"
            onChange={(event) => {
              const value = event.currentTarget.value
              if (
                value === 'normal' ||
                value === 'large' ||
                value === 'extra-large'
              ) {
                updateSettings({ textSize: value })
              }
            }}
            value={settings.textSize}
          >
            <option value="normal">{t('Normal')}</option>
            <option value="large">{t('Large')}</option>
            <option value="extra-large">{t('Extra large')}</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            checked={settings.highContrast}
            className="h-5 w-5 accent-forest"
            onChange={(event) =>
              updateSettings({ highContrast: event.target.checked })
            }
            type="checkbox"
          />
          {t('High contrast')}
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            checked={settings.simpleLanguage}
            className="h-5 w-5 accent-forest"
            onChange={(event) =>
              updateSettings({ simpleLanguage: event.target.checked })
            }
            type="checkbox"
          />
          {t('Simple language')}
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            checked={settings.reduceMotion}
            className="h-5 w-5 accent-forest"
            onChange={(event) =>
              updateSettings({ reduceMotion: event.target.checked })
            }
            type="checkbox"
          />
          {t('Reduce motion')}
        </label>
        <label className="grid gap-1">
          <span>{t('Language')}</span>
          <select
            aria-label={t('Language')}
            className="focus-ring min-h-11 rounded-lg border border-line bg-canvas px-3"
            onChange={(event) => {
              const value = event.currentTarget.value
              if (value === 'English' || value === 'Hindi') {
                updateSettings({ language: value })
              }
            }}
            value={settings.language}
          >
            <option value="English">{t('English')}</option>
            <option value="Hindi">{t('Hindi')}</option>
          </select>
        </label>
      </fieldset>
    </details>
  )
}
