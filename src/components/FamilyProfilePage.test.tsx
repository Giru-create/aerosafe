// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FamilyProfilePage } from './FamilyProfilePage'
import { AccessibilityProvider } from '../contexts/AccessibilityContext'
import { PROFILE_STORAGE_KEY } from '../services/profileStorage'
import type { FamilyProfile } from '../types/profile'
import type { AirQualitySnapshot } from '../types/airQuality'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.restoreAllMocks()
})

const savedProfile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: false,
  members: [
    {
      id: 'member-1',
      name: 'Household',
      ageGroup: 'Child under 5',
      healthConditions: ['asthma'],
      spendsOutdoors: true,
      outdoorMinutes: 60,
    },
    {
      id: 'member-2',
      name: 'Elder',
      ageGroup: 'Older adult 60+',
      healthConditions: ['heart disease'],
      spendsOutdoors: false,
      outdoorMinutes: 10,
    },
  ],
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

const mockSnapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'Asia/Kolkata',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 125.4, unit: 'µg/m³' },
    pm10: { value: 210, unit: 'µg/m³' },
    nitrogenDioxide: { value: 45, unit: 'µg/m³' },
    ozone: { value: 20, unit: 'µg/m³' },
    carbonMonoxide: { value: 1.2, unit: 'mg/m³' },
    sulphurDioxide: { value: 8, unit: 'µg/m³' },
  },
  currentAqi: 185,
  category: 'Unhealthy',
  forecast: [],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

describe('FamilyProfilePage', () => {
  it('creates and reviews a profile, supports duplicate, remove, and navigation buttons', async () => {
    const user = userEvent.setup()
    render(
      <AccessibilityProvider>
        <FamilyProfilePage snapshot={null} />
      </AccessibilityProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()

    const nameInput = screen.getByLabelText('Name or label')
    await user.type(nameInput, 'Alex')

    // Duplicate member
    await user.click(screen.getByRole('button', { name: 'Duplicate' }))
    expect(screen.getByText('Member 2')).toBeTruthy()

    // Remove the duplicated member
    const removeButtons = screen.getAllByRole('button', { name: 'Remove' })
    await user.click(removeButtons[1]!)
    expect(screen.queryByText('Member 2')).toBeNull()

    // Add member via Add button
    await user.click(screen.getByRole('button', { name: 'Add household member' }))
    expect(screen.getByText('Member 2')).toBeTruthy()
    const nameInputs = screen.getAllByLabelText('Name or label')
    await user.type(nameInputs[1]!, 'Sam')

    // Navigate using Continue button
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByLabelText('Primary commute mode')).toBeTruthy()

    // Navigate Back
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()

    // Step navigation buttons
    await user.click(screen.getByRole('button', { name: '5. Review' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByRole('heading', { name: 'Profile summary' })).toBeTruthy()
  })

  it('can reset an existing profile or cancel reset', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(savedProfile))
    
    // Cancel confirm
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { unmount } = render(
      <AccessibilityProvider>
        <FamilyProfilePage snapshot={null} />
      </AccessibilityProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Reset profile' }))
    expect(screen.getByRole('heading', { name: 'Profile summary' })).toBeTruthy()
    unmount()

    // Confirm reset
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(
      <AccessibilityProvider>
        <FamilyProfilePage snapshot={null} />
      </AccessibilityProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Reset profile' }))
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()
  })

  it('shows validation errors, toggles conditions, and saves changes across all steps', async () => {
    const user = userEvent.setup()
    render(
      <AccessibilityProvider>
        <FamilyProfilePage snapshot={null} />
      </AccessibilityProvider>,
    )

    // Try saving without name -> validation error
    await user.click(screen.getByRole('button', { name: '5. Review' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByRole('alert').textContent).toContain('Add a name or label')

    // Fill name in step 0, toggle age, health conditions, outdoors, and outdoor minutes
    await user.click(screen.getByRole('button', { name: '1. Household' }))
    await user.type(screen.getByLabelText('Name or label'), 'Household Leader')
    await user.selectOptions(screen.getByLabelText('Age group'), 'Child under 5')
    await user.click(screen.getByLabelText('asthma'))
    await user.click(screen.getByLabelText('asthma')) // uncheck asthma
    await user.click(screen.getByLabelText('allergies'))
    await user.click(screen.getByLabelText('Spends time outdoors'))
    const minutesInput = screen.getByLabelText('Typical outdoor minutes')
    await user.clear(minutesInput)
    await user.type(minutesInput, '45')

    // Step 2: Daily routine
    await user.click(screen.getByRole('button', { name: '2. Daily routine' }))
    await user.selectOptions(screen.getByLabelText('Primary commute mode'), 'bus')
    const commuteTimeInput = screen.getByLabelText('Typical commute time')
    await user.clear(commuteTimeInput)
    await user.type(commuteTimeInput, '45 minutes')
    await user.selectOptions(screen.getByLabelText('Outdoor exercise preference'), 'walking')
    const activityInput = screen.getByLabelText('Usual outdoor activity time')
    await user.clear(activityInput)
    await user.type(activityInput, 'Evening')
    await user.type(screen.getByLabelText('School or office timing (optional)'), '9am - 5pm')

    // Step 3: Home environment
    await user.click(screen.getByRole('button', { name: '3. Home environment' }))
    await user.selectOptions(screen.getByLabelText('Air purifier available'), 'yes')
    await user.selectOptions(screen.getByLabelText('Purifier location'), 'bedroom')
    await user.selectOptions(screen.getByLabelText('Cooking fuel'), 'biomass')
    await user.selectOptions(screen.getByLabelText('Kitchen exhaust/chimney'), 'no')
    await user.selectOptions(screen.getByLabelText('Home ventilation'), 'limited ventilation')
    await user.selectOptions(screen.getByLabelText('Tobacco smoke or incense'), 'sometimes')
    await user.selectOptions(screen.getByLabelText('Budget preference'), 'free only')

    // Step 4: Preferences
    await user.click(screen.getByRole('button', { name: '4. Preferences' }))
    await user.click(screen.getByLabelText('Hindi'))
    
    // Check and uncheck alternative
    await user.click(screen.getByLabelText('public transport'))
    await user.click(screen.getByLabelText('carpooling'))
    await user.click(screen.getByLabelText('public transport')) // uncheck -> leaves carpooling
    await user.click(screen.getByLabelText('carpooling')) // uncheck -> resets to ['none']

    // Uncheck consent -> validation error
    const consentBox = screen.getByLabelText(
      'I understand AeroSafe provides general guidance, not medical advice.',
    )
    await user.click(consentBox) // uncheck consent
    await user.click(screen.getByRole('button', { name: '5. Review' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(screen.getByRole('alert').textContent).toContain('general-guidance notice')

    // Re-check consent and save
    await user.click(screen.getByRole('button', { name: '4. Preferences' }))
    const consentBox2 = screen.getByLabelText(
      'I understand AeroSafe provides general guidance, not medical advice.',
    )
    await user.click(consentBox2)
    await user.click(screen.getByRole('button', { name: '5. Review' }))
    await user.click(screen.getByRole('button', { name: 'Save profile' }))

    expect(screen.getByRole('heading', { name: 'Profile summary' })).toBeTruthy()
  })

  it('renders snapshot context, highest-risk member, and allows editing saved profile', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(savedProfile))

    render(
      <AccessibilityProvider>
        <FamilyProfilePage snapshot={mockSnapshot} />
      </AccessibilityProvider>,
    )

    expect(screen.getByRole('heading', { name: 'Profile summary' })).toBeTruthy()
    expect(screen.getByText(/Current context/)).toBeTruthy()
    expect(screen.getByText(/Delhi, India · AQI 185/)).toBeTruthy()
    expect(screen.getByText(/Highest-risk household member:/)).toBeTruthy()

    // Click Edit profile -> navigates back to step 0
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    expect(screen.getByRole('heading', { name: 'Household members' })).toBeTruthy()
    expect((screen.getAllByLabelText('Name or label')[0] as HTMLInputElement).value).toBe('Household')
  })
})
