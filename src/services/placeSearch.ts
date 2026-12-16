import dataUrl from '@/data/camarines-sur-places.json?url'

export interface PlaceResult {
  name: string
  detail: string
  latitude: number
  longitude: number
}

/** name, city or town, latitude, longitude, other names. From OpenStreetMap (ODbL). */
type Row = [string, string, number, number, string?]
interface Entry {
  row: Row
  name: string
  all: string
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

// The places are part of the app: no search service to be down, and nothing
// typed leaves the device. Downloaded the first time someone searches.
let loading: Promise<Entry[]> | null = null
function load(): Promise<Entry[]> {
  loading ??= fetch(dataUrl)
    .then(async (res) => {
      if (!res.ok) throw new Error(`place list failed to load: ${res.status}`)
      const rows = (await res.json()) as Row[]
      return rows.map((row) => ({ row, name: plain(row[0]), all: plain(`${row[0]} ${row[4] ?? ''} ${row[1]}`) }))
    })
    .catch((err: unknown) => {
      loading = null
      throw err
    })
  return loading
}

export async function searchPlaces(
  query: string,
  near: { latitude: number; longitude: number } | null,
): Promise<PlaceResult[]> {
  const q = plain(query).trim()
  const words = q.split(/\s+/)
  const entries = await load()
  if (!q) return []

  const score = (e: Entry) => (e.name === q ? 0 : e.name.startsWith(q) ? 1 : e.name.includes(q) ? 2 : 3)
  const away = (e: Entry) => (near ? (e.row[2] - near.latitude) ** 2 + (e.row[3] - near.longitude) ** 2 : 0)
  return entries
    .filter((e) => words.every((w) => e.all.includes(w)))
    .map((e) => ({ e, score: score(e), away: away(e) }))
    .sort((a, b) => a.score - b.score || a.away - b.away)
    .slice(0, 8)
    .map(({ e: { row } }) => ({ name: row[0], detail: `${row[1]}, Camarines Sur`, latitude: row[2], longitude: row[3] }))
}
