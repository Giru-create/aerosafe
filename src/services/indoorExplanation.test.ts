import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AirQualitySnapshot } from '../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../types/profile'
import type { IndoorRecommendation } from '../types/indoorCoach'
import { explainIndoorRecommendations } from './indoorExplanation'

const profile: FamilyProfile = {
  version: 1,
  consentAcknowledged: true,
  aiDataSharingAcknowledged: true,
  members: [
    {
      id: 'private-id',
      name: 'Private name',
      ageGroup: 'Adult 18–59',
      healthConditions: ['none'],
      spendsOutdoors: false,
      outdoorMinutes: 30,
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
    purifierAvailable: 'yes',
    purifierLocation: 'bedroom',
    cookingFuel: 'LPG',
    kitchenExhaust: 'yes',
    ventilation: 'open windows',
    smokeExposure: 'no',
    budget: 'low cost',
  },
  preferences: { language: 'English', alternatives: ['none'] },
  updatedAt: '2026-11-29T10:00:00.000Z',
}

const snapshot: AirQualitySnapshot = {
  locationName: 'Delhi',
  latitude: 28.6,
  longitude: 77.2,
  country: 'India',
  timezone: 'Asia/Kolkata',
  retrievedAt: '2026-11-29T10:00:00.000Z',
  pollutants: {
    pm2_5: { value: 30, unit: 'µg/m³' },
    pm10: { value: 40, unit: 'µg/m³' },
    nitrogenDioxide: { value: 20, unit: 'µg/m³' },
    ozone: { value: 30, unit: 'µg/m³' },
    carbonMonoxide: { value: 300, unit: 'µg/m³' },
    sulphurDioxide: { value: 5, unit: 'µg/m³' },
  },
  currentAqi: 50,
  category: 'Good',
  forecast: [],
  trend: 'stable',
  bestOutdoorWindow: null,
  worstOutdoorWindow: null,
  dataSource: 'Open-Meteo',
  isDemoData: false,
}

const risk: RiskAssessment = {
  level: 'moderate',
  score: 40,
  factors: ['Current outdoor air information'],
  precautions: ['Follow local advisories'],
  highestRiskMember: null,
  explanation: 'Planning context only.',
}

const recommendation: IndoorRecommendation = {
  id: 'use-purifier',
  category: 'Air purification',
  title: 'Run the purifier',
  action: 'Use the purifier in the bedroom according to its instructions.',
  whenToDoIt: 'When spending time in the room.',
  whyItHelps: 'It may reduce airborne particles in that room.',
  effectiveness: 'medium',
  costTier: 'free',
  evidenceNote: 'Performance varies.',
  appliesTo: ['whole household'],
  confidence: 'medium',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('indoor explanation service', () => {
  it('sends only consented, minimized profile and selected recommendation context', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          explanations: [
            {
              id: recommendation.id,
              explanation:
                'The available device may filter particles in that room.',
            },
          ],
          isFallback: false,
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    await explainIndoorRecommendations({
      snapshot,
      profile,
      risk,
      recommendations: [recommendation],
    })

    const request = fetchMock.mock.calls[0]?.[1]
    const body = JSON.parse(String(request?.body)) as {
      familyProfile: { members: Array<Record<string, unknown>> }
      recommendations: Array<Record<string, unknown>>
      riskOutput: Record<string, unknown>
      forecast: unknown[]
    }
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/indoor-coach/explain')
    expect(body.familyProfile.members[0]).not.toHaveProperty('name')
    expect(body.familyProfile.members[0]).not.toHaveProperty('id')
    expect(body.recommendations).toEqual([
      {
        id: recommendation.id,
        title: recommendation.title,
        action: recommendation.action,
        whyItHelps: recommendation.whyItHelps,
      },
    ])
    expect(body.riskOutput.level).toBe('moderate')
    expect(body.forecast).toEqual([])
  })

  it('refuses to serialize a profile without explicit AI sharing consent', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      explainIndoorRecommendations({
        snapshot,
        profile: { ...profile, aiDataSharingAcknowledged: false },
        risk,
        recommendations: [recommendation],
      }),
    ).rejects.toThrow('Consent is required')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('handles HTTP error responses and schema-invalid data', async () => {
    // !response.ok with JSON error body
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'Indoor rate limit exceeded' }), { status: 429 }),
      ),
    )
    await expect(
      explainIndoorRecommendations({ snapshot, profile, risk, recommendations: [recommendation] }),
    ).rejects.toThrow('Indoor rate limit exceeded')

    // !response.ok with unparseable body -> default error message
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('Service Down', { status: 503 }),
      ),
    )
    await expect(
      explainIndoorRecommendations({ snapshot, profile, risk, recommendations: [recommendation] }),
    ).rejects.toThrow('Indoor recommendations could not be explained.')

    // response.ok with invalid schema
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ notAnExplanation: true }), { status: 200 }),
      ),
    )
    await expect(
      explainIndoorRecommendations({ snapshot, profile, risk, recommendations: [recommendation] }),
    ).rejects.toThrow('The explanation service returned invalid data.')
  })
})
