import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { z } from 'zod'
import { en, hi, simple, simpleHi } from '../i18n/messages'

const accessibilitySettingsSchema = z
  .object({
    textSize: z.enum(['normal', 'large', 'extra-large']),
    highContrast: z.boolean(),
    simpleLanguage: z.boolean(),
    reduceMotion: z.boolean(),
    language: z.enum(['English', 'Hindi']),
  })
  .strict()

export type AccessibilitySettings = z.infer<typeof accessibilitySettingsSchema>
export type MessageKey = keyof typeof en

const STORAGE_KEY = 'aerosafe.accessibility-settings.v1'
const fallbackSettings: AccessibilitySettings = {
  textSize: 'normal',
  highContrast: false,
  simpleLanguage: false,
  reduceMotion: false,
  language: 'English',
}

function systemPreference(query: string): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(query).matches
  )
}

function settingsDefaults(): AccessibilitySettings {
  return {
    ...fallbackSettings,
    highContrast: systemPreference('(prefers-contrast: more)'),
    reduceMotion: systemPreference('(prefers-reduced-motion: reduce)'),
  }
}

function loadAccessibilitySettings(): AccessibilitySettings {
  const defaults = settingsDefaults()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const parsed: unknown = JSON.parse(raw)
    const result = accessibilitySettingsSchema.safeParse(parsed)
    return result.success ? result.data : defaults
  } catch {
    return defaults
  }
}

type AccessibilityContextValue = {
  settings: AccessibilitySettings
  updateSettings: (changes: Partial<AccessibilitySettings>) => void
  t: (key: string) => string
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(
  null,
)

/** Provides persistent, validated accessibility preferences and app translations. */
export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AccessibilitySettings>(
    loadAccessibilitySettings,
  )

  const updateSettings = useCallback(
    (changes: Partial<AccessibilitySettings>) => {
      setSettings((current) => ({ ...current, ...changes }))
    },
    [],
  )

  useEffect(() => {
    const root = document.documentElement
    root.dataset.textSize = settings.textSize
    root.dataset.highContrast = String(settings.highContrast)
    root.dataset.simpleLanguage = String(settings.simpleLanguage)
    root.dataset.reduceMotion = String(settings.reduceMotion)
    root.lang = settings.language === 'Hindi' ? 'hi' : 'en'
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // The in-memory preference remains usable when browser storage is unavailable.
    }
  }, [settings])

  const t = useCallback(
    (key: string) => {
      const catalog: Record<string, string> =
        settings.language === 'Hindi'
          ? settings.simpleLanguage
            ? simpleHi
            : hi
          : settings.simpleLanguage
            ? simple
            : en
      return catalog[key] ?? key
    },
    [settings.language, settings.simpleLanguage],
  )

  const value = useMemo(
    () => ({ settings, updateSettings, t }),
    [settings, t, updateSettings],
  )

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  )
}

/** Reads the current accessibility settings and translator. */
// eslint-disable-next-line react-refresh/only-export-components
export function useAccessibility(): AccessibilityContextValue {
  const context = useContext(AccessibilityContext)
  if (!context) {
    throw new Error(
      'useAccessibility must be used within AccessibilityProvider.',
    )
  }
  return context
}
