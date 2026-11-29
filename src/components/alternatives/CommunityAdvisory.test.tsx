// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import { createDemoSnapshot } from '../../services/airQuality'
import { CommunityAdvisory } from './CommunityAdvisory'

const actions = [
  'Arrange a shared school pickup or office carpool only with people you already coordinate with.',
  'Avoid unnecessary idling during pickup and drop-off when it is safe to do so.',
]

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.unstubAllGlobals()
})

describe('CommunityAdvisory', () => {
  it('keeps checklist state local and shares only the general summary', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { writeText },
      share: undefined,
    })

    const { container } = render(
      <AccessibilityProvider>
        <main>
          <CommunityAdvisory
            actions={actions}
            snapshot={createDemoSnapshot({
              name: 'Private city',
              latitude: 28.6,
              longitude: 77.2,
              country: 'Private country',
            })}
          />
        </main>
      </AccessibilityProvider>,
    )

    expect((await axe(container)).violations).toEqual([])
    const firstAction = actions[0]!
    const checkbox = screen.getByRole('checkbox', {
      name: firstAction,
    }) as HTMLInputElement
    fireEvent.click(checkbox)
    expect(checkbox.checked).toBe(true)

    const summary = screen.getByRole('textbox', {
      name: 'Summary for sharing',
    }) as HTMLTextAreaElement
    expect(summary.value).toContain(`[x] ${firstAction}`)
    expect(summary.value).not.toContain('Private city')
    expect(summary.value).not.toContain('Private country')

    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(summary.value))
    expect(screen.getByRole('status').textContent).toBe('Summary copied.')
  })

  it('shares successfully and reports a cancelled share', async () => {
    const share = vi.fn().mockResolvedValueOnce(undefined)
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: undefined })
    const { rerender } = render(
      <AccessibilityProvider>
        <CommunityAdvisory actions={[]} snapshot={null} />
      </AccessibilityProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Summary shared.'))

    share.mockRejectedValueOnce(new DOMException('Dismissed', 'AbortError'))
    rerender(
      <AccessibilityProvider>
        <CommunityAdvisory actions={[]} snapshot={null} />
      </AccessibilityProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sharing was cancelled.'))
  })

  it('falls back to copy after a non-cancellation share failure', async () => {
    const share = vi.fn().mockRejectedValue(new Error('Share unavailable'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', {
      ...navigator,
      share,
      clipboard: { writeText },
    })
    render(
      <AccessibilityProvider>
        <CommunityAdvisory actions={[]} snapshot={null} />
      </AccessibilityProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(screen.getByRole('status').textContent).toBe('Summary copied.')
  })

  it('reports when neither sharing nor clipboard is available', async () => {
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: undefined })
    render(
      <AccessibilityProvider>
        <CommunityAdvisory actions={[]} snapshot={null} />
      </AccessibilityProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(
      'Could not share summary. Select and copy the text below.',
    ))
  })
})
