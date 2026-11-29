import { useMemo, useState } from 'react'
import type { AirQualitySnapshot, GeoLocation } from '../../types/airQuality'
import type { FamilyProfile, RiskAssessment } from '../../types/profile'
import type { SustainableOption } from '../../types/sustainableAlternatives'
import { explainSustainableRecommendations } from '../../services/sustainableExplanation'
import { preferredOptions } from '../../utils/emissions'
import { createSustainablePlan } from '../../utils/sustainableAlternatives'
import { optionalNumber, planContextKey } from './alternativesHelpers'

export function useSustainablePlan({
  snapshot,
  location,
  profile,
  risk,
}: {
  snapshot: AirQualitySnapshot | null
  location: GeoLocation | null
  profile: FamilyProfile | null
  risk: RiskAssessment | null
}) {
  const selectedSnapshot =
    snapshot &&
    (!location ||
      (snapshot.latitude === location.latitude &&
        snapshot.longitude === location.longitude))
      ? snapshot
      : null
  const [distance, setDistance] = useState('')
  const [outdoorMinutes, setOutdoorMinutes] = useState('')
  const [errandTrips, setErrandTrips] = useState('')
  const [availableOptions, setAvailableOptions] = useState<SustainableOption[]>(
    () => preferredOptions(profile),
  )
  const [hasPlanned, setHasPlanned] = useState(false)
  const [isExplaining, setIsExplaining] = useState(false)
  const [explanationResult, setExplanationResult] = useState<{
    contextKey: string
    explanations: Record<string, string>
    message: string | null
  } | null>(null)

  const plan = useMemo(() => {
    if (!hasPlanned) return null
    return createSustainablePlan({
      snapshot: selectedSnapshot,
      forecast: selectedSnapshot?.forecast ?? [],
      profile,
      risk,
      routine: {
        roundTripDistanceKm: optionalNumber(distance),
        commuteOutdoorMinutes: optionalNumber(outdoorMinutes),
        separateErrandTripsToday: optionalNumber(errandTrips),
        availableOptions,
      },
    })
  }, [availableOptions, distance, errandTrips, hasPlanned, outdoorMinutes, profile, risk, selectedSnapshot])

  const contextKey =
    selectedSnapshot && plan ? planContextKey(selectedSnapshot, plan) : ''

  function toggleOption(option: SustainableOption) {
    setAvailableOptions((current) =>
      current.includes(option)
        ? current.filter((value) => value !== option)
        : [...current, option],
    )
  }

  async function explainPlan() {
    if (
      !selectedSnapshot ||
      !profile ||
      !risk ||
      !plan ||
      !profile.aiDataSharingAcknowledged
    )
      return
    setIsExplaining(true)
    setExplanationResult({ contextKey, explanations: {}, message: null })
    try {
      const result = await explainSustainableRecommendations({
        snapshot: selectedSnapshot,
        profile,
        risk,
        recommendations: plan.recommendations,
      })
      setExplanationResult(
        result.isFallback
          ? {
              contextKey,
              explanations: {},
              message:
                result.message ??
                'AI explanations are unavailable; the rule-based plan remains available.',
            }
          : {
              contextKey,
              explanations: Object.fromEntries(
                result.explanations.map(({ id, explanation }) => [
                  id,
                  explanation,
                ]),
              ),
              message:
                'AI-enhanced explanations add context only; the rule-based plan is unchanged.',
            },
      )
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : 'The AI explanation service is unavailable.'
      setExplanationResult({
        contextKey,
        explanations: {},
        message: `${message} Rule-based recommendations remain available.`,
      })
    } finally {
      setIsExplaining(false)
    }
  }

  return {
    snapshot: selectedSnapshot,
    plan,
    distance,
    setDistance,
    outdoorMinutes,
    setOutdoorMinutes,
    errandTrips,
    setErrandTrips,
    availableOptions,
    toggleOption,
    hasPlanned,
    setHasPlanned,
    isExplaining,
    explainPlan,
    contextKey,
    explanationResult,
  }
}
