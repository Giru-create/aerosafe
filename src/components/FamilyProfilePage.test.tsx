// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FamilyProfilePage } from './FamilyProfilePage'
import { AccessibilityProvider } from '../contexts/AccessibilityContext'
import { PROFILE_STORAGE_KEY } from '../services/profileStorage'
import type { FamilyProfile } from '../types/profile'

afterEach(() => { cleanup(); window.localStorage.clear(); vi.restoreAllMocks() })

const savedProfile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [{
    id: 'member-1',
    name: 'Household',
    ageGroup: 'Adult 18–59',
    healthConditions: ['none'],
    spendsOutdoors: false,
    outdoorMinutes: 30,
  }],
  routine: {
    commuteMode: 'car',
    commuteTime: '30 minutes',
    exercise: 'none',
    usualActivityTime: 'Morning',
    schoolOrOfficeTiming: '',
  },
  home: {
    purifierAvailable: 'no',
    purifierLocation: 'none',
    cookingFuel: 'LPG',
    kitchenExhaust: 'yes',
    ventilation: 'open windows',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['none'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

describe('FamilyProfilePage', () => {
  it('creates and reviews a profile, supports reset and member controls', async () => {
    const user = userEvent.setup()
    render(<AccessibilityProvider><FamilyProfilePage snapshot={null} /></AccessibilityProvider>)
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()
    const name = screen.getByLabelText('Name or label')
    await user.type(name, 'Home')
    await user.click(screen.getByRole('button', { name: '2. Daily routine' }))
    await user.click(screen.getByRole('button', { name: '1. Household' }))
    await user.click(screen.getByRole('button', { name: 'Add household member' }))
    expect(screen.getByText('Member 2')).toBeTruthy()
    await user.type(screen.getAllByLabelText('Name or label')[1]!, 'Second')
    await user.click(screen.getByRole('button', { name: '5. Review' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByRole('heading', { name: 'Profile summary' })).toBeTruthy()
  })

  it('can reset an existing profile', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(savedProfile))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AccessibilityProvider><FamilyProfilePage snapshot={null} /></AccessibilityProvider>)
    await user.click(screen.getByRole('button', { name: 'Reset profile' }))
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()
  })

  it('renders the household section by default and after resetting a saved profile', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<AccessibilityProvider><FamilyProfilePage snapshot={null} /></AccessibilityProvider>)
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()
    unmount()

    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(savedProfile))
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AccessibilityProvider><FamilyProfilePage snapshot={null} /></AccessibilityProvider>)
    await user.click(screen.getByRole('button', { name: 'Reset profile' }))
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()
  })
})
