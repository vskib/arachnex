import { afterEach, describe, expect, it, vi } from 'vitest'
import { searchPlaces } from './placeSearch'

const answer = (body: unknown, ok = true) => {
  const fetchMock = vi.fn().mockResolvedValue({ ok, json: async () => body })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
afterEach(() => vi.unstubAllGlobals())

describe('searchPlaces', () => {
  it('turns results into a name, a line saying where, and coordinates', async () => {
    answer({
      features: [
        { geometry: { coordinates: [123.19, 13.62] }, properties: { name: 'SM Naga', city: 'Naga', state: 'Bicol Region' } },
        { geometry: { coordinates: [123.2, 13.6] }, properties: { street: 'Panganiban Drive', city: 'Naga' } },
        { geometry: { coordinates: [123.2, 13.6] }, properties: {} },
      ],
    })
    await expect(searchPlaces('SM Naga', null)).resolves.toEqual([
      { name: 'SM Naga', detail: 'Naga, Bicol Region', latitude: 13.62, longitude: 123.19 },
      { name: 'Panganiban Drive', detail: 'Naga', latitude: 13.6, longitude: 123.2 },
    ])
  })

  it('tells the search service only roughly where the map is', async () => {
    const fetchMock = answer({ features: [] })
    await searchPlaces('sm', { latitude: 13.621277, longitude: 123.189429 })
    const url = new URL(String(fetchMock.mock.calls[0]![0]))
    expect([url.searchParams.get('lat'), url.searchParams.get('lon')]).toEqual(['13.6', '123.2'])
  })

  it('fails when the service does', async () => {
    answer({}, false)
    await expect(searchPlaces('sm', null)).rejects.toThrow()
  })
})
