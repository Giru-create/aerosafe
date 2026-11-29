// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as airQualityService from '../services/airQuality'
import type { AirQualitySnapshot, GeoLocation } from '../types/airQuality'
import { useAirQuality } from './useAirQuality'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useAirQuality', () => {
  it('aborts stale requests and never replaces the selected location with stale data', async () => {
    const firstLocation: GeoLocation = {
      name: 'Delhi',
      latitude: 28.6,
      longitude: 77.2,
      country: 'India',
    }
    const secondLocation: GeoLocation = {
      name: 'Mumbai',
      latitude: 19.1,
      longitude: 72.9,
      country: 'India',
    }
    const requests: Array<{
      signal: AbortSignal | undefined
      resolve: (snapshot: AirQualitySnapshot) => void
    }> = []
    vi.spyOn(airQualityService, 'fetchAirQualitySnapshot').mockImplementation(
      (_location, signal) =>
        new Promise((resolve) => requests.push({ signal, resolve })),
    )

    const { result, rerender } = renderHook(
      ({ location }: { location: GeoLocation | null }) =>
        useAirQuality(location),
      { initialProps: { location: firstLocation } },
    )
    await waitFor(() => expect(requests).toHaveLength(1))

    rerender({ location: secondLocation })
    await waitFor(() => expect(requests).toHaveLength(2))
    expect(requests[0]?.signal?.aborted).toBe(true)
    expect(result.current.snapshot).toBeNull()

    await act(async () => {
      requests[1]?.resolve(airQualityService.createDemoSnapshot(secondLocation))
    })
    expect(result.current.snapshot?.locationName).toBe('Mumbai')

    await act(async () => {
      requests[0]?.resolve(airQualityService.createDemoSnapshot(firstLocation))
    })
    expect(result.current.snapshot?.locationName).toBe('Mumbai')
  })
})
