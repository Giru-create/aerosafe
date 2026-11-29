import { MapPin, Moon, Navigation, Search, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Brand } from './Brand'
import { searchLocations } from '../services/geocoding'
import type { GeoLocation } from '../types/airQuality'
import { useAccessibility } from '../contexts/AccessibilityContext'
import { AccessibilitySettingsPanel } from './AccessibilitySettingsPanel'

type AppHeaderProps = {
  isDark: boolean
  onToggleTheme: () => void
  selectedLocation: GeoLocation | null
  onLocationSelect: (location: GeoLocation) => void
}

export function AppHeader({
  isDark,
  onToggleTheme,
  selectedLocation,
  onLocationSelect,
}: AppHeaderProps) {
  const { t } = useAccessibility()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeoLocation[]>([])
  const [searchError, setSearchError] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [isLocating, setIsLocating] = useState(false)

  useEffect(() => {
    let active = true
    const normalized = query.trim()
    if (normalized.length < 2) {
      return () => {
        active = false
      }
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      searchLocations(normalized, controller.signal)
        .then((locations) => {
          if (!active) return
          setResults(locations)
          if (locations.length === 0)
            setSearchError(t('No matching locations found.'))
        })
        .catch(() => {
          if (!active || controller.signal.aborted) return
          setResults([])
          setSearchError(t('Location search failed.'))
        })
        .finally(() => {
          if (active) setIsSearching(false)
        })
    }, 300)

    return () => {
      active = false
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [query, t])

  function useMyLocation() {
    setLocationError(null)
    if (!navigator.geolocation) {
      setLocationError(t('Geolocation is not supported by this browser.'))
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onLocationSelect({
          name: t('My location'),
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          country: 'Current position',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })
        setIsLocating(false)
        setQuery('')
        setResults([])
      },
      (reason) => {
        const messages: Record<number, string> = {
          1: t(
            'Location permission was denied. Allow location access or search for a city instead.',
          ),
          2: t(
            'Your location could not be determined. Please search for a city instead.',
          ),
          3: t(
            'Finding your location timed out. Please try again or search manually.',
          ),
        }
        setLocationError(
          messages[reason.code] ?? t('Could not retrieve your location.'),
        )
        setIsLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-4 px-4 py-4 sm:px-6 lg:flex-nowrap lg:px-10">
        <Brand />
        <p className="hidden text-sm text-muted xl:block">
          {t('Breathe smarter. Plan safer. Live cleaner.')}
        </p>
        <div className="ml-auto flex w-full flex-wrap items-start justify-end gap-2 sm:w-auto sm:flex-nowrap sm:gap-3">
          <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
            <label className="flex min-h-11 items-center gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-muted shadow-sm transition focus-within:border-forest focus-within:ring-2 focus-within:ring-forest/15">
              <MapPin
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-forest"
              />
              <span className="sr-only">
                {t('Search for a city or locality')}
              </span>
              <input
                aria-autocomplete="list"
                aria-controls="location-results"
                aria-describedby={
                  searchError ? 'location-search-error' : undefined
                }
                aria-expanded={
                  results.length > 0 || isSearching || Boolean(searchError)
                }
                aria-invalid={Boolean(searchError)}
                aria-label={t('Search for a city or locality')}
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
                maxLength={80}
                onChange={(event) => {
                  const nextQuery = event.target.value
                  setQuery(nextQuery)
                  if (nextQuery.trim().length < 2) {
                    setResults([])
                    setSearchError(null)
                    setIsSearching(false)
                  } else {
                    setIsSearching(true)
                    setSearchError(null)
                  }
                }}
                placeholder={selectedLocation?.name ?? t('Search city or area')}
                role="combobox"
                type="search"
                value={query}
              />
              <Search aria-hidden="true" className="h-4 w-4 shrink-0" />
            </label>
            {(results.length > 0 || isSearching || searchError) && (
              <ul
                className="absolute right-0 z-30 mt-2 w-full min-w-72 rounded-xl border border-line bg-surface p-2 shadow-lift"
                id="location-results"
                role="list"
              >
                {isSearching && (
                  <li className="px-3 py-2 text-sm text-muted" role="status">
                    {t('Searching locations…')}
                  </li>
                )}
                {!isSearching && searchError && (
                  <li
                    className="px-3 py-2 text-sm text-muted"
                    id="location-search-error"
                    role="status"
                  >
                    {searchError}
                  </li>
                )}
                {results.map((location) => (
                  <li
                    key={`${location.latitude}-${location.longitude}-${location.name}`}
                  >
                    <button
                      className="focus-ring flex min-h-11 w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-canvas"
                      onClick={() => {
                        onLocationSelect(location)
                        setQuery('')
                        setResults([])
                        setLocationError(null)
                      }}
                      type="button"
                    >
                      <span className="text-sm font-semibold text-ink">
                        {location.name}
                      </span>
                      <span className="text-xs text-muted">
                        {[location.admin1, location.country]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            aria-label={
              isLocating ? t('Finding your location…') : t('Use my location')
            }
            className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-forest transition hover:bg-canvas disabled:cursor-wait disabled:opacity-60"
            disabled={isLocating}
            onClick={useMyLocation}
            title={t('Use my location')}
            type="button"
          >
            <Navigation aria-hidden="true" className="h-[18px] w-[18px]" />
          </button>
          <button
            aria-label={
              isDark ? t('Switch to light theme') : t('Switch to dark theme')
            }
            className="focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink transition hover:bg-canvas"
            onClick={onToggleTheme}
            type="button"
          >
            {isDark ? (
              <Sun aria-hidden="true" className="h-[18px] w-[18px]" />
            ) : (
              <Moon aria-hidden="true" className="h-[18px] w-[18px]" />
            )}
          </button>
          <AccessibilitySettingsPanel />
        </div>
        {locationError && (
          <p
            className="w-full text-sm text-red-700 dark:text-red-300"
            id="location-error"
            role="alert"
          >
            {locationError}
          </p>
        )}
      </div>
    </header>
  )
}
