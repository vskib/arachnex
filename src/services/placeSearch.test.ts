import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rows = [
  ['Naga', 'Naga', 13.624, 123.185],
  ['Jollibee', 'Naga', 13.62431, 123.18549],
  ['Jollibee', 'Iriga', 13.421, 123.41],
  ['Minor Basilica of Our Lady of Peñafrancia', 'Naga', 13.63208, 123.19994],
  ['SM City Naga', 'Naga', 13.62107, 123.19033],
  ['Smart Center', 'Pili', 13.556, 123.274],
  ['Bicol Medical Center', 'Naga', 13.62359, 123.19867, 'BMC'],
]
let searchPlaces: typeof import('./placeSearch').searchPlaces
const names = async (q: string) => (await searchPlaces(q, null)).map((r) => r.name)

beforeEach(async () => {
  vi.resetModules()
  ;({ searchPlaces } = await import('./placeSearch'))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => rows }))
})
afterEach(() => vi.unstubAllGlobals())

describe('searchPlaces', () => {
  it('gives the name, where it is, and coordinates', async () => {
    await expect(searchPlaces('sm city', null)).resolves.toEqual([
      { name: 'SM City Naga', detail: 'Naga, Camarines Sur', latitude: 13.62107, longitude: 123.19033 },
    ])
  })

  it('finds words that aren’t next to each other', async () => {
    expect(await names('sm naga')).toEqual(['SM City Naga'])
  })

  it('doesn’t care about ñ or capitals', async () => {
    expect(await names('PENAFRANCIA')).toEqual(['Minor Basilica of Our Lady of Peñafrancia'])
  })

  it('knows other names for a place', async () => {
    expect(await names('bmc')).toEqual(['Bicol Medical Center'])
  })

  it('tells branches apart by town', async () => {
    expect(await names('jollibee iriga')).toEqual(['Jollibee'])
  })

  it('puts the nearest branch first', async () => {
    const found = await searchPlaces('jollibee', { latitude: 13.42, longitude: 123.41 })
    expect(found.map((r) => r.detail)).toEqual(['Iriga, Camarines Sur', 'Naga, Camarines Sur'])
  })

  it('puts a name that is exactly what was typed first', async () => {
    expect((await names('naga'))[0]).toBe('Naga')
  })

  it('finds nothing outside the list', async () => {
    expect(await names('eiffel tower')).toEqual([])
  })

  it('downloads the list once, and from the app itself', async () => {
    await searchPlaces('sm', null)
    await searchPlaces('naga', null)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(String(vi.mocked(fetch).mock.calls[0]![0])).not.toMatch(/^https?:/)
  })

  it('can try again after a failed download', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))
    await expect(searchPlaces('sm', null)).rejects.toThrow()
    expect(await names('sm city')).toEqual(['SM City Naga'])
  })
})
