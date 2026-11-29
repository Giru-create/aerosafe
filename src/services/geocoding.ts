import { z } from 'zod'
import type { GeoLocation } from '../types/airQuality'
import { MemoryCache } from './cache'
import { createProviderRequestSignal } from './requestSignal'

const querySchema = z.string().trim().min(2).max(80)
const geocodingSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        timezone: z.string().optional(),
      }),
    )
    .optional(),
})

export const geocodingCache = new MemoryCache(10 * 60 * 1000)

function sanitizeQuery(query: string): string {
  const withoutControls = Array.from(query, (character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127 ? ' ' : character
  }).join('')
  return withoutControls.replace(/\s+/g, ' ').trim()
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<GeoLocation[]> {
  const sanitizedQuery = sanitizeQuery(query)
  const parsedQuery = querySchema.safeParse(sanitizedQuery)
  if (!parsedQuery.success) return []
  const normalizedQuery = parsedQuery.data
  const cacheKey = normalizedQuery.toLocaleLowerCase()
  const cached = geocodingCache.get<GeoLocation[]>(cacheKey)
  if (cached) return cached

  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.searchParams.set('name', normalizedQuery)
  url.searchParams.set('count', '8')
  url.searchParams.set('language', 'en')
  url.searchParams.set('format', 'json')

  const response = await fetch(url, {
    signal: createProviderRequestSignal(signal),
  })
  if (!response.ok) {
    if (response.status === 429)
      throw new Error(
        'Location search is rate limited. Please try again shortly.',
      )
    throw new Error('Location search is unavailable right now.')
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    throw new Error('The location service returned an unreadable response.')
  }

  const parsed = geocodingSchema.safeParse(json)
  if (!parsed.success)
    throw new Error('The location service returned invalid data.')

  const locations = (parsed.data.results ?? []).map((result) => ({
    name: result.name,
    latitude: result.latitude,
    longitude: result.longitude,
    country: result.country ?? 'Unknown country',
    ...(result.admin1 ? { admin1: result.admin1 } : {}),
    ...(result.timezone ? { timezone: result.timezone } : {}),
  }))
  geocodingCache.set(cacheKey, locations)
  return locations
}
