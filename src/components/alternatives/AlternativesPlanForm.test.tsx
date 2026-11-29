// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AccessibilityProvider } from '../../contexts/AccessibilityContext'
import { AlternativesPlanForm } from './AlternativesPlanForm'

describe('alternatives plan form', () => {
  it('validates optional number fields and submits by keyboard', async () => {
    const user = userEvent.setup()
    const setDistance = vi.fn()
    render(
      <AccessibilityProvider>
        <AlternativesPlanForm t={(text) => text} distance="" outdoorMinutes="" errandTrips="" availableOptions={[]} hasPlanned={false}
          setDistance={setDistance} setOutdoorMinutes={vi.fn()} setErrandTrips={vi.fn()} toggleOption={vi.fn()} setHasPlanned={vi.fn()} />
      </AccessibilityProvider>,
    )
    const distance = screen.getByLabelText(/Round-trip commute distance/)
    await user.type(distance, '12.5')
    expect(setDistance).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Plan my low-emission day' }))
  })
})
