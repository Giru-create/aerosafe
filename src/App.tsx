import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AppHeader } from './components/AppHeader'
import { Dashboard } from './components/Dashboard'
import { SideNavigation } from './components/SideNavigation'
import type { GeoLocation } from './types/airQuality'
import { loadFamilyProfile } from './services/profileStorage'
import { useAirQuality } from './hooks/useAirQuality'
import { assessFamilyRisk } from './utils/riskEngine'
import type { DailyPlan } from './server/ai/schemas/dailyPlanSchema'
import { useAccessibility } from './contexts/AccessibilityContext'

const FamilyProfilePage = lazy(() =>
  import('./components/FamilyProfilePage').then((module) => ({
    default: module.FamilyProfilePage,
  })),
)
const DailyPlanPage = lazy(() =>
  import('./components/plan/DailyPlanPage').then((module) => ({
    default: module.DailyPlanPage,
  })),
)
const ChatPanel = lazy(() =>
  import('./components/plan/AskAeroSafeChat').then((module) => ({
    default: module.ChatPanel,
  })),
)
const IndoorAirCoachPage = lazy(() =>
  import('./components/indoor/IndoorAirCoachPage').then((module) => ({
    default: module.IndoorAirCoachPage,
  })),
)
const SustainableAlternativesPage = lazy(() =>
  import('./components/alternatives/SustainableAlternativesPage').then(
    (module) => ({ default: module.SustainableAlternativesPage }),
  ),
)

function App() {
  const { t } = useAccessibility()
  const [isDark, setIsDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  )
  const [selectedLocation, setSelectedLocation] = useState<GeoLocation | null>(
    null,
  )
  const [route, setRoute] = useState(window.location.hash)
  const previousRoute = useRef(route)
  const [dailyPlan, setDailyPlan] = useState<DailyPlan | null>(null)
  const airQuality = useAirQuality(selectedLocation)
  const profile = loadFamilyProfile()
  const assessment = profile
    ? assessFamilyRisk(airQuality.snapshot, profile)
    : null

  useEffect(() => {
    const handleRoute = () => setRoute(window.location.hash)
    window.addEventListener('hashchange', handleRoute)
    return () => window.removeEventListener('hashchange', handleRoute)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
  }, [isDark])

  useEffect(() => {
    if (previousRoute.current === route) return
    previousRoute.current = route

    const pageRegion = document.getElementById('page-region')
    if (!pageRegion) return
    const expectedPage =
      {
        '#family-profile': 'family-profile',
        '#daily-plan': 'daily-plan',
        '#ask-aerosafe': 'ask-aerosafe',
        '#indoor-air': 'indoor-air',
        '#alternatives': 'alternatives',
      }[route] ?? 'overview'

    const focusMain = () => {
      const main = pageRegion.querySelector<HTMLElement>(
        `main[data-page-route="${expectedPage}"]`,
      )
      if (!main) return false
      main.focus({ preventScroll: true })
      return true
    }

    if (focusMain()) return
    const observer = new MutationObserver(() => {
      if (focusMain()) observer.disconnect()
    })
    observer.observe(pageRegion, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [route])

  function toggleTheme() {
    setIsDark((current) => !current)
  }

  return (
    <div className="min-h-screen bg-canvas text-ink transition-colors">
      <a className="skip-link" href="#main-content">
        {t('Skip to main content')}
      </a>
      <AppHeader
        isDark={isDark}
        onLocationSelect={setSelectedLocation}
        onToggleTheme={toggleTheme}
        selectedLocation={selectedLocation}
      />
      <div
        className="mx-auto grid w-full max-w-[1440px] gap-6 px-4 pb-10 pt-5 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:px-10 lg:pt-8"
        id="page-region"
      >
        <SideNavigation />
        <Suspense
          fallback={
            <div
              aria-live="polite"
              className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted"
              role="status"
            >
              {t('Loading page')}
            </div>
          }
        >
          {route === '#family-profile' ? (
            <FamilyProfilePage snapshot={airQuality.snapshot} />
          ) : route === '#daily-plan' ? (
            <DailyPlanPage
              onPlanChange={setDailyPlan}
              snapshot={airQuality.snapshot}
            />
          ) : route === '#ask-aerosafe' ? (
            <ChatPanel
              snapshot={airQuality.snapshot}
              profile={profile}
              plan={dailyPlan}
            />
          ) : route === '#indoor-air' ? (
            <IndoorAirCoachPage
              error={airQuality.error}
              isLoading={airQuality.isLoading}
              location={selectedLocation}
              onRetry={airQuality.retry}
              profile={profile}
              snapshot={airQuality.snapshot}
            />
          ) : route === '#alternatives' ? (
            <SustainableAlternativesPage
              error={airQuality.error}
              isLoading={airQuality.isLoading}
              location={selectedLocation}
              onRetry={airQuality.retry}
              profile={profile}
              risk={assessment}
              snapshot={airQuality.snapshot}
            />
          ) : (
            <Dashboard
              assessment={assessment}
              error={airQuality.error}
              isLoading={airQuality.isLoading}
              location={selectedLocation}
              onRetry={airQuality.retry}
              profileExists={profile !== null}
              snapshot={airQuality.snapshot}
            />
          )}
        </Suspense>
      </div>
      <footer className="border-t border-line bg-surface px-4 py-5 text-center text-sm text-muted">
        {t('General clean-air information for families and communities.')}
      </footer>
    </div>
  )
}

export default App
