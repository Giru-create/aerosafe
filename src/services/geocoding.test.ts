import { afterEach, describe, expect, it, vi } from 'vitest'
import { geocodingCache, searchLocations } from './geocoding'

afterEach(() => {
  vi.unstubAllGlobals()
  geocodingCache.clear()
})

describe('geocoding error handling', () => {
  it('searches without API keys or authentication headers', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                name: 'Delhi',
                latitude: 28.6,
                longitude: 77.2,
                country: 'India',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(searchLocations('Delhi')).resolves.toHaveLength(1)

    const [requestUrl, requestInit] = fetchMock.mock.calls[0] ?? []
    const url = new URL(String(requestUrl))
    expect(url.hostname).toBe('geocoding-api.open-meteo.com')
    expect(url.searchParams.has('apikey')).toBe(false)
    expect(requestInit?.signal).toBeInstanceOf(AbortSignal)
  })

  it('reports rate-limit responses clearly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('', { status: 429 })),
    )
    await expect(searchLocations('Delhi')).rejects.toThrow('rate limited')
  })

  it('passes an abort signal to the location provider request', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ results: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()

    await searchLocations('Delhi', controller.signal)

    const requestSignal = fetchMock.mock.calls[0]?.[1]?.signal
    expect(requestSignal).toBeInstanceOf(AbortSignal)
    controller.abort()
    expect(requestSignal?.aborted).toBe(true)
  })

  it('reports malformed JSON clearly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('not json', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    await expect(searchLocations('Delhi')).rejects.toThrow('unreadable')
  })

  it('caches validated results and sanitizes bounded queries', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            results: [
              {
                name: 'Delhi',
                latitude: 28.6,
                longitude: 77.2,
                country: 'India',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )
    vi.stubGlobal('fetch', fetchMock)

    await searchLocations('Del\u0000hi')
    await searchLocations('Del hi')
    await expect(searchLocations('x'.repeat(81))).resolves.toEqual([])

    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
