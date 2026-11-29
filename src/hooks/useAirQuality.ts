import { useCallback, useEffect, useState } from 'react'
import {
  createDemoSnapshot,
  fetchAirQualitySnapshot,
} from '../services/airQuality'
import { airQualityCache } from '../services/cache'
import type { AirQualitySnapshot, GeoLocation } from '../types/airQuality'

type AirQualityState = {
  snapshot: AirQualitySnapshot | null
  isLoading: boolean
  error: string | null
  retry: () => void
}

type StoredAirQualityState = {
  requestKey: string | null
  snapshot: AirQualitySnapshot | null
  isLoading: boolean
  error: string | null
}

export function useAirQuality(location: GeoLocation | null): AirQualityState {
  const [requestVersion, setRequestVersion] = useState(0)
  const [state, setState] = useState<StoredAirQualityState>({
    requestKey: null,
    snapshot: null,
    isLoading: false,
    error: null,
  })
  const requestKey = location
    ? `${location.latitude},${location.longitude}:${requestVersion}`
    : null

  useEffect(() => {
    if (!location || !requestKey) return

    const controller = new AbortController()

    fetchAirQualitySnapshot(location, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setState({
            requestKey,
            snapshot: result,
            isLoading: false,
            error: null,
          })
        }
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        const message =
          reason instanceof Error
            ? reason.message
            : 'Live air-quality data could not be retrieved.'
        setState({
          requestKey,
          snapshot: createDemoSnapshot(location),
          isLoading: false,
          error: message,
        })
      })

    return () => {
      controller.abort()
    }
  }, [location, requestKey])

  const retry = useCallback(() => {
    airQualityCache.clear()
    setRequestVersion((version) => version + 1)
  }, [])

  const stateMatchesRequest = state.requestKey === requestKey
  return {
    snapshot: stateMatchesRequest ? state.snapshot : null,
    isLoading: requestKey !== null && (!stateMatchesRequest || state.isLoading),
    error: stateMatchesRequest ? state.error : null,
    retry,
  }
}
