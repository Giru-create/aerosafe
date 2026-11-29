import { useCallback, useState } from 'react'
import { fetchDailyPlan, type PlanRequestContext } from '../services/dailyPlan'
import type { DailyPlan } from '../server/ai/schemas/dailyPlanSchema'
import { createFallbackPlan } from '../utils/fallbackPlanner'
import { assessFamilyRisk } from '../utils/riskEngine'

export function useDailyPlan() {
  const [plan, setPlan] = useState<DailyPlan | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [context, setContext] = useState<PlanRequestContext | null>(null)

  const generate = useCallback(async (nextContext: PlanRequestContext) => {
    setContext(nextContext)
    setIsLoading(true)
    setError(null)
    try {
      setPlan(await fetchDailyPlan(nextContext))
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : 'The plan could not be generated.'
      const assessment = assessFamilyRisk(
        nextContext.airQuality,
        nextContext.familyProfile,
      )
      setPlan(
        createFallbackPlan(
          nextContext.airQuality,
          nextContext.familyProfile,
          assessment,
        ),
      )
      setError(`${message} Showing a rule-based fallback plan.`)
    } finally {
      setIsLoading(false)
    }
  }, [])

  const retry = useCallback(() => {
    if (context) void generate(context)
  }, [context, generate])

  return { plan, isLoading, error, generate, retry }
}
