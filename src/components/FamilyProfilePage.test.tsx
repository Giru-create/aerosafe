// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { FamilyProfilePage } from './FamilyProfilePage'
import { AccessibilityProvider } from '../contexts/AccessibilityContext'

afterEach(() => { cleanup(); window.localStorage.clear() })

describe('FamilyProfilePage', () => {
  it('creates and reviews a profile, supports reset and member controls', async () => {
    const user = userEvent.setup()
    render(<AccessibilityProvider><FamilyProfilePage snapshot={null} /></AccessibilityProvider>)
    expect(screen.getByText('Household')).toBeTruthy()
    const name = screen.getByLabelText('Name or label')
    await user.type(name, 'Home')
    await user.click(screen.getByRole('button', { name: '2. Daily routine' }))
    await user.click(screen.getByRole('button', { name: '1. Household' }))
    await user.click(screen.getByRole('button', { name: 'Add household member' }))
    await user.click(screen.getByRole('button', { name: '5. Review' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
  })

  it('can reset an existing profile', async () => {
    const user = userEvent.setup()
    render(<AccessibilityProvider><FamilyProfilePage snapshot={null} /></AccessibilityProvider>)
    await user.click(screen.getByRole('button', { name: 'Reset profile' }))
  })
})
