import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import type { SustainableRecommendation } from '../types/sustainableAlternatives'
import { explainSustainableRecommendations } from './sustainableExplanation'

const member = {
  id: 'private-member-id',
  name: 'Private member name',
  ageGroup: 'Adult 18–59' as const,
  healthConditions: ['none' as const],
  spendsOutdoors: false,
  outdoorMinutes: 20,
}

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'UTC',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 12, unit: 'µg/m³' },
    pm10: { value: null, unit: 'µg/m³' },
    nitrogenDioxide: { value: null, unit: 'µg/m³' },
    ozone: { value: null, unit: 'µg/m³' },
    carbonMonoxide: { value: null, unit: 'µg/m³' },
    sulphurDioxide: { value: null, unit: 'µg/m³' },
  },
  currentAqi: 40,
  category: 'Good',
  forecast: [],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [member],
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
    ventilation: 'limited ventilation',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['none'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

const risk: RiskAssessment = {
  level: 'low',
  score: 10,
  factors: [],
  precautions: [],
  highestRiskMember: member,
  explanation: 'A planning aid only.',
}

const recommendation: SustainableRecommendation = {
  id: 'transit',
  title: 'Public transport',
  category: 'transport',
  action: 'Use transit if available.',
  whyItHelps: 'Shared travel may reduce per-person emissions.',
  feasibility: 'moderate',
  costTier: 'low',
  exposureImpact: 'similar',
  emissionImpact: 'lower',
  estimatedCO2SavedKg: 1.2,
  bestTimeWindow: 'For the planned commute.',
  tradeoffs: 'Service and occupancy vary.',
  confidence: 'medium',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sustainable explanation service', () => {
  it('sends only consented, anonymized plan context to its server endpoint', async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        void input
        void init
        return {
          ok: true,
          json: async () => ({ explanations: [], isFallback: true }),
        } as Response
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    await explainSustainableRecommendations({
      snapshot,
      profile,
      risk,
      recommendations: [recommendation],
    })
    const requestOptions = fetchMock.mock.calls[0]?.[1]
    const requestBody = JSON.parse(String(requestOptions?.body)) as Record<
      string,
      unknown
    >
    const serialized = JSON.stringify(requestBody)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(Object.keys(requestBody).sort()).toEqual([
      'airQuality',
      'familyProfile',
      'forecast',
      'recommendations',
      'riskOutput',
    ])
    expect(serialized).not.toContain('Private member name')
    expect(serialized).not.toContain('private-member-id')
  })

  it('does not send profile data without optional AI-sharing consent', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await expect(
      explainSustainableRecommendations({
        snapshot,
        profile: { ...profile, aiDataSharingAcknowledged: false },
        risk,
        recommendations: [recommendation],
      }),
    ).rejects.toThrow('Consent is required')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('handles undefined estimatedCO2SavedKg, HTTP errors, and schema-invalid data', async () => {
    const recWithoutCO2 = { ...recommendation, estimatedCO2SavedKg: undefined }
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ explanations: [], isFallback: true }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    await explainSustainableRecommendations({
      snapshot,
      profile,
      risk,
      recommendations: [recWithoutCO2],
    })
    expect(fetchMock).toHaveBeenCalledOnce()

    // 429 with JSON body
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Sustainable limit exceeded' }), { status: 429 }),
      ),
    )
    await expect(
      explainSustainableRecommendations({ snapshot, profile, risk, recommendations: [recommendation] }),
    ).rejects.toThrow('Sustainable limit exceeded')

    // 503 with non-JSON body
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unavailable', { status: 503 })))
    await expect(
      explainSustainableRecommendations({ snapshot, profile, risk, recommendations: [recommendation] }),
    ).rejects.toThrow('Sustainable recommendations could not be explained.')

    // 200 with invalid schema
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ invalid: true }), { status: 200 })),
    )
    await expect(
      explainSustainableRecommendations({ snapshot, profile, risk, recommendations: [recommendation] }),
    ).rejects.toThrow('The explanation service returned invalid data.')
  })
})
