// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IndoorChecklist } from './IndoorChecklist'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import type { IndoorChecklistItem } from '../../types/indoorCoach'
import * as indoorChecklistService from '../../services/indoorChecklist'

const mockItems: IndoorChecklistItem[] = [
  { id: 'close-windows', label: 'Keep windows closed.' },
  { id: 'run-purifier', label: 'Run purifier in bedroom.' },
]

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('IndoorChecklist', () => {
  it('toggles completion, hides items, and restores them', () => {
    render(
      <AccessibilityProvider>
        <IndoorChecklist date="2026-11-29" items={mockItems} />
      </AccessibilityProvider>,
    )

    expect(screen.getByText('0 of 2 complete')).toBeTruthy()

    // Check item
    const check1 = screen.getByLabelText('Keep windows closed.')
    fireEvent.click(check1)
    expect((check1 as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText('1 of 2 complete')).toBeTruthy()

    // Uncheck item
    fireEvent.click(check1)
    expect((check1 as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText('0 of 2 complete')).toBeTruthy()

    // Hide item
    const hideBtn = screen.getByLabelText('Hide checklist action: Keep windows closed.')
    fireEvent.click(hideBtn)
    expect(screen.queryByLabelText('Keep windows closed.')).toBeNull()
    expect(screen.getByText('Show 1 hidden actions')).toBeTruthy()

    // Show hidden and restore
    fireEvent.click(screen.getByText('Show 1 hidden actions'))
    expect(screen.getByText('Hide unapplied actions')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }))

    // Now restored
    expect(screen.getByLabelText('Keep windows closed.')).toBeTruthy()
  })

  it('shows empty state when all items are hidden and shows storage error on failure', () => {
    // Mock saveIndoorChecklistState to return false
    vi.spyOn(indoorChecklistService, 'saveIndoorChecklistState').mockReturnValue(false)

    render(
      <AccessibilityProvider>
        <IndoorChecklist date="2026-11-29" items={mockItems} />
      </AccessibilityProvider>,
    )

    // Hide both items
    const hideButtons = screen.getAllByTitle('Hide this action')
    fireEvent.click(hideButtons[0]!)

    // Storage error should be displayed
    expect(screen.getByRole('status').textContent).toContain('Browser storage is unavailable')

    // Hide the second item
    const hideBtn2 = screen.getByTitle('Hide this action')
    fireEvent.click(hideBtn2)

    // Empty state message
    expect(
      screen.getByText('All checklist actions are hidden. Restore any that apply to your home.'),
    ).toBeTruthy()
  })
})
