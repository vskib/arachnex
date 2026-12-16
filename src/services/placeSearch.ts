export interface PlaceResult {
  name: string
  detail: string
  latitude: number
  longitude: number
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: { name?: string; street?: string; district?: string; city?: string; state?: string }
}

// Photon: free OpenStreetMap search by Komoot, no key. Allowed in vercel.json's connect-src.
const URL_BASE = 'https://photon.komoot.io/api/'

export async function searchPlaces(
  query: string,
  near: { latitude: number; longitude: number } | null,
): Promise<PlaceResult[]> {
  const params = new URLSearchParams({ q: query, limit: '5' })
  if (near) {
    // Enough to prefer the right city, and no more.
    params.set('lat', near.latitude.toFixed(1))
    params.set('lon', near.longitude.toFixed(1))
  }
  const res = await fetch(`${URL_BASE}?${params}`, { signal: AbortSignal.timeout(10_000), referrerPolicy: 'origin' })
  if (!res.ok) throw new Error(`place search failed: ${res.status}`)
  const body = (await res.json()) as { features?: PhotonFeature[] }
  return (body.features ?? []).flatMap(({ geometry, properties: p }) => {
    const name = p.name ?? p.street
    if (!name) return []
    const detail = [...new Set([p.city ?? p.district, p.state])].filter((x) => x && x !== name).join(', ')
    return { name, detail, latitude: geometry.coordinates[1], longitude: geometry.coordinates[0] }
  })
}
