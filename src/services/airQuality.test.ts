import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GeoLocation } from '../types/airQuality'
import {
  fetchAirQualitySnapshot,
  normalizeAirQualityResponse,
} from './airQuality'
import { airQualityCache } from './cache'

afterEach(() => {
  vi.unstubAllGlobals()
  airQualityCache.clear()
})

describe('air-quality response normalization', () => {
  it('normalizes current, hourly, and pollutant data', () => {
    const location: GeoLocation = {
      name: 'Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      country: 'India',
      timezone: 'Asia/Kolkata',
    }
    const snapshot = normalizeAirQualityResponse(
      location,
      {
        latitude: 28.614,
        longitude: 77.209,
        timezone: 'Asia/Kolkata',
        current: {
          time: '2026-01-01T00:00',
          interval: 3600,
          pm2_5: 45,
          pm10: 80,
          nitrogen_dioxide: 30,
          ozone: 42,
          carbon_monoxide: 500,
          sulphur_dioxide: 10,
          us_aqi: 128,
        },
        hourly: {
          time: ['2026-01-01T00:00', '2026-01-01T01:00'],
          pm2_5: [45, 40],
          pm10: [80, 72],
          us_aqi: [128, 118],
          european_aqi: [55, 50],
        },
        current_units: { pm2_5: 'µg/m³' },
      },
      null,
    )

    expect(snapshot.locationName).toBe('Delhi')
    expect(snapshot.currentAqi).toBe(128)
    expect(snapshot.category).toBe('Unhealthy for Sensitive Groups')
    expect(snapshot.pollutants.pm2_5).toEqual({ value: 45, unit: 'µg/m³' })
    expect(snapshot.forecast).toHaveLength(2)
  })

  it('fetches Open-Meteo data without API keys or authentication headers', async () => {
    const location: GeoLocation = {
      name: 'Delhi',
      latitude: 28.6,
      longitude: 77.2,
      country: 'India',
    }
    const airResponse = {
      latitude: 28.6,
      longitude: 77.2,
      timezone: 'Asia/Kolkata',
      current: {
        time: '2026-11-29T10:00',
        interval: 3600,
        pm2_5: 20,
        pm10: 30,
        us_aqi: 40,
        european_aqi: 15,
      },
      hourly: {
        time: ['2026-11-29T10:00'],
        pm2_5: [20],
        pm10: [30],
        us_aqi: [40],
        european_aqi: [15],
      },
    }
    const weatherResponse = {
      current: {
        time: '2026-11-29T10:00',
        interval: 900,
        temperature_2m: 20,
        relative_humidity_2m: 50,
        wind_speed_10m: 5,
        weather_code: 1,
      },
      hourly: {
        time: ['2026-11-29T10:00'],
        temperature_2m: [20],
        relative_humidity_2m: [50],
        wind_speed_10m: [5],
        weather_code: [1],
      },
    }
    const responses = [
      new Response(JSON.stringify(airResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
      new Response(JSON.stringify(weatherResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ]
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => {
        void _input
        void _init
        return responses.shift()!
      },
    )
    vi.stubGlobal('fetch', fetchMock)

    const snapshot = await fetchAirQualitySnapshot(location)

    expect(snapshot.locationName).toBe('Delhi')
    expect(snapshot.isDemoData).toBe(false)
    expect(snapshot.pollutants.pm2_5.value).toBe(20)
    expect(snapshot.weather?.temperature).toBe(20)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const [input, init] of fetchMock.mock.calls) {
      const url = new URL(String(input))
      expect(url.hostname).toMatch(/open-meteo\.com$/)
      expect(url.searchParams.has('apikey')).toBe(false)
      expect(init?.signal).toBeInstanceOf(AbortSignal)
    }
  })
})
