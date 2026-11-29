// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { Dashboard } from './components/Dashboard'
import { FamilyProfilePage } from './components/FamilyProfilePage'
import { SustainableAlternativesPage } from './components/alternatives/SustainableAlternativesPage'
import { IndoorAirCoachPage } from './components/indoor/IndoorAirCoachPage'
import { ChatPanel } from './components/plan/AskAeroSafeChat'
import { DailyPlanPage } from './components/plan/DailyPlanPage'
import { AccessibilityProvider } from './contexts/AccessibilityContext'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const pages = [
  [
    'dashboard',
    () => (
      <Dashboard
        assessment={null}
        error={null}
        isLoading={false}
        location={null}
        onRetry={() => undefined}
        profileExists={false}
        snapshot={null}
      />
    ),
  ],
  ['family profile', () => <FamilyProfilePage snapshot={null} />],
  ['daily plan', () => <DailyPlanPage snapshot={null} />],
  ['chat', () => <ChatPanel plan={null} profile={null} snapshot={null} />],
  [
    'indoor coach',
    () => (
      <IndoorAirCoachPage
        error={null}
        isLoading={false}
        location={null}
        onRetry={() => undefined}
        profile={null}
        snapshot={null}
      />
    ),
  ],
  [
    'sustainable alternatives',
    () => (
      <SustainableAlternativesPage
        error={null}
        isLoading={false}
        location={null}
        onRetry={() => undefined}
        profile={null}
        risk={null}
        snapshot={null}
      />
    ),
  ],
] as const

describe('main-page accessibility', () => {
  it.each(pages)('%s has no axe violations', async (_name, page) => {
    const { container } = render(
      <AccessibilityProvider>{page()}</AccessibilityProvider>,
    )
    const results = await axe(container)
    expect(results.violations).toEqual([])
  })
})
