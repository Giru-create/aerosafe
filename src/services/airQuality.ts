import { z } from 'zod'
import { airQualityCache, normalizedCacheKey } from './cache'
import { createProviderRequestSignal } from './requestSignal'
import type {
  AirQualityApiResponse,
  AirQualitySnapshot,
  ForecastPoint,
  GeoLocation,
  WeatherApiResponse,
} from '../types/airQuality'
import {
  calculateTrend,
  findOutdoorWindows,
  getAQICategory,
} from '../utils/aqi'

const currentValue = z.union([z.number(), z.null(), z.string()])
const airSchema: z.ZodType<AirQualityApiResponse> = z.object({
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string().optional(),
  current: z.record(z.string(), currentValue).optional(),
  hourly: z
    .object({
      time: z.array(z.string()).optional(),
    })
    .catchall(z.array(z.union([z.number(), z.null(), z.string()])))
    .optional(),
  hourly_units: z.record(z.string(), z.string()).optional(),
  current_units: z.record(z.string(), z.string()).optional(),
})

const weatherSchema: z.ZodType<WeatherApiResponse> = z.object({
  current: z.record(z.string(), currentValue).optional(),
  hourly: z
    .object({ time: z.array(z.string()).optional() })
    .catchall(z.array(z.union([z.number(), z.null(), z.string()])))
    .optional(),
  hourly_units: z.record(z.string(), z.string()).optional(),
  current_units: z.record(z.string(), z.string()).optional(),
})

const VARIABLES = [
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
  'carbon_monoxide',
  'sulphur_dioxide',
  'european_aqi',
  'us_aqi',
] as const

function readJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  return response
    .json()
    .catch(() => {
      throw new Error('The air-quality service returned unreadable data.')
    })
    .then((json: unknown) => {
      const parsed = schema.safeParse(json)
      if (!parsed.success)
        throw new Error('The air-quality service returned invalid data.')
      return parsed.data
    })
}

async function fetchAir(
  location: GeoLocation,
  signal?: AbortSignal,
): Promise<AirQualityApiResponse> {
  const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality')
  url.searchParams.set('latitude', String(location.latitude))
  url.searchParams.set('longitude', String(location.longitude))
  url.searchParams.set('current', VARIABLES.join(','))
  url.searchParams.set('hourly', VARIABLES.join(','))
  url.searchParams.set('forecast_days', '2')
  url.searchParams.set('timezone', 'auto')

  const response = await fetch(url, {
    signal: createProviderRequestSignal(signal),
  })
  if (!response.ok) {
    if (response.status === 429)
      throw new Error(
        'The air-quality service is rate limited. Please retry shortly.',
      )
    throw new Error('Live air-quality data is currently unavailable.')
  }
  return readJson<AirQualityApiResponse>(response, airSchema)
}

async function fetchWeather(
  location: GeoLocation,
  signal?: AbortSignal,
): Promise<WeatherApiResponse | null> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(location.latitude))
  url.searchParams.set('longitude', String(location.longitude))
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
  )
  url.searchParams.set(
    'hourly',
    'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
  )
  url.searchParams.set('forecast_days', '2')
  url.searchParams.set('timezone', 'auto')

  try {
    const response = await fetch(url, {
      signal: createProviderRequestSignal(signal),
    })
    if (!response.ok) return null
    return await readJson<WeatherApiResponse>(response, weatherSchema)
  } catch (error) {
    if (signal?.aborted) throw error
    return null
  }
}

function numberAt(
  data: Record<string, Array<number | null | string>> | undefined,
  key: string,
  index: number,
): number | null {
  const value = data?.[key]?.[index]
  return typeof value === 'number' ? value : null
}

function currentNumberAt(
  data: Record<string, number | null | string> | undefined,
  key: string,
): number | null {
  const value = data?.[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function normalizeAirQualityResponse(
  location: GeoLocation,
  air: AirQualityApiResponse,
  weather: WeatherApiResponse | null,
): AirQualitySnapshot {
  const hourly = air.hourly
  const times = hourly?.time
  const weatherHourly = weather?.hourly
  const forecast: ForecastPoint[] = []
  const count = Math.min(48, times?.length ?? 0)

  for (let index = 0; index < count; index += 1) {
    const time = times?.[index]
    if (typeof time !== 'string') continue
    const pm25 = numberAt(hourly, 'pm2_5', index)
    const usAqi = numberAt(hourly, 'us_aqi', index)
    const europeanAqi = numberAt(hourly, 'european_aqi', index)
    forecast.push({
      time,
      pm2_5: pm25,
      pm10: numberAt(hourly, 'pm10', index),
      nitrogenDioxide: numberAt(hourly, 'nitrogen_dioxide', index),
      ozone: numberAt(hourly, 'ozone', index),
      carbonMonoxide: numberAt(hourly, 'carbon_monoxide', index),
      sulphurDioxide: numberAt(hourly, 'sulphur_dioxide', index),
      europeanAqi,
      usAqi,
      temperature: numberAt(weatherHourly, 'temperature_2m', index),
      relativeHumidity: numberAt(weatherHourly, 'relative_humidity_2m', index),
      windSpeed: numberAt(weatherHourly, 'wind_speed_10m', index),
      weatherCode: numberAt(weatherHourly, 'weather_code', index),
    })
  }

  const current = air.current
  const currentUsAqi = currentNumberAt(current, 'us_aqi')
  const currentEuropeanAqi = currentNumberAt(current, 'european_aqi')
  const currentAqi = currentUsAqi ?? currentEuropeanAqi
  const windows = findOutdoorWindows(forecast)

  return {
    locationName: location.name,
    latitude: location.latitude,
    longitude: location.longitude,
    country: location.country,
    timezone: air.timezone ?? location.timezone ?? 'UTC',
    retrievedAt: new Date().toISOString(),
    pollutants: {
      pm2_5: {
        value: currentNumberAt(current, 'pm2_5'),
        unit: air.current_units?.pm2_5 ?? 'µg/m³',
      },
      pm10: {
        value: currentNumberAt(current, 'pm10'),
        unit: air.current_units?.pm10 ?? 'µg/m³',
      },
      nitrogenDioxide: {
        value: currentNumberAt(current, 'nitrogen_dioxide'),
        unit: air.current_units?.nitrogen_dioxide ?? 'µg/m³',
      },
      ozone: {
        value: currentNumberAt(current, 'ozone'),
        unit: air.current_units?.ozone ?? 'µg/m³',
      },
      carbonMonoxide: {
        value: currentNumberAt(current, 'carbon_monoxide'),
        unit: air.current_units?.carbon_monoxide ?? 'µg/m³',
      },
      sulphurDioxide: {
        value: currentNumberAt(current, 'sulphur_dioxide'),
        unit: air.current_units?.sulphur_dioxide ?? 'µg/m³',
      },
    },
    currentAqi,
    category: getAQICategory(
      currentAqi,
      currentUsAqi !== null ? 'us' : 'european',
    ),
    forecast,
    trend: calculateTrend(forecast),
    bestOutdoorWindow: windows.best,
    worstOutdoorWindow: windows.worst,
    dataSource: 'Open-Meteo',
    isDemoData: false,
    ...(weather?.current
      ? {
          weather: {
            temperature: currentNumberAt(weather.current, 'temperature_2m'),
            relativeHumidity: currentNumberAt(
              weather.current,
              'relative_humidity_2m',
            ),
            windSpeed: currentNumberAt(weather.current, 'wind_speed_10m'),
            weatherCode: currentNumberAt(weather.current, 'weather_code'),
          },
        }
      : {}),
  }
}

export async function fetchAirQualitySnapshot(
  location: GeoLocation,
  signal?: AbortSignal,
): Promise<AirQualitySnapshot> {
  const key = normalizedCacheKey(location.latitude, location.longitude, [
    ...VARIABLES,
  ])
  const cached = airQualityCache.get<AirQualitySnapshot>(key)
  if (cached) return cached

  const [air, weather] = await Promise.all([
    fetchAir(location, signal),
    fetchWeather(location, signal),
  ])
  const snapshot = normalizeAirQualityResponse(location, air, weather)
  airQualityCache.set(key, snapshot)
  return snapshot
}

export function createDemoSnapshot(location: GeoLocation): AirQualitySnapshot {
  const now = new Date()
  const forecast: ForecastPoint[] = Array.from({ length: 48 }, (_, index) => {
    const time = new Date(now.getTime() + index * 60 * 60 * 1000)
    const pm25 =
      Math.round((118 + Math.sin(index / 4) * 22 + (index % 12) * 1.7) * 10) /
      10
    const usAqi = Math.round(pm25 * 1.72 + 18)
    return {
      time: time.toISOString(),
      pm2_5: pm25,
      pm10: Math.round((pm25 * 1.35 + 30) * 10) / 10,
      nitrogenDioxide: 38 + (index % 5) * 3,
      ozone: 34 + (index % 7) * 4,
      carbonMonoxide: 420 + (index % 6) * 35,
      sulphurDioxide: 8 + (index % 4),
      europeanAqi: Math.round(usAqi * 0.72),
      usAqi,
      temperature: 6 + Math.sin(index / 5) * 3,
      relativeHumidity: 68 + (index % 8) * 2,
      windSpeed: 8 + (index % 5),
      weatherCode: 2,
    }
  })
  const windows = findOutdoorWindows(forecast)
  const currentAqi = forecast[0]?.usAqi ?? null
  return {
    locationName: location.name,
    latitude: location.latitude,
    longitude: location.longitude,
    country: location.country,
    timezone: location.timezone ?? 'UTC',
    retrievedAt: now.toISOString(),
    pollutants: {
      pm2_5: { value: forecast[0]?.pm2_5 ?? null, unit: 'µg/m³' },
      pm10: { value: forecast[0]?.pm10 ?? null, unit: 'µg/m³' },
      nitrogenDioxide: {
        value: forecast[0]?.nitrogenDioxide ?? null,
        unit: 'µg/m³',
      },
      ozone: { value: forecast[0]?.ozone ?? null, unit: 'µg/m³' },
      carbonMonoxide: {
        value: forecast[0]?.carbonMonoxide ?? null,
        unit: 'µg/m³',
      },
      sulphurDioxide: {
        value: forecast[0]?.sulphurDioxide ?? null,
        unit: 'µg/m³',
      },
    },
    currentAqi,
    category: getAQICategory(currentAqi),
    forecast,
    trend: calculateTrend(forecast),
    bestOutdoorWindow: windows.best,
    worstOutdoorWindow: windows.worst,
    dataSource: 'Open-Meteo',
    isDemoData: true,
    weather: {
      temperature: forecast[0]?.temperature ?? null,
      relativeHumidity: forecast[0]?.relativeHumidity ?? null,
      windSpeed: forecast[0]?.windSpeed ?? null,
      weatherCode: forecast[0]?.weatherCode ?? null,
    },
  }
}
