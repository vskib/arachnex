import { useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { searchPlaces, type PlaceResult } from '@/services/placeSearch'

interface PlaceSearchProps {
  /** Results near here come first. */
  near: { latitude: number; longitude: number } | null
  onPick: (result: PlaceResult) => void
}

/** Searches only when asked to (Enter or the button), so half-typed text isn't sent anywhere. */
export function PlaceSearch({ near, onPick }: PlaceSearchProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function run() {
    const q = query.trim()
    if (!q || busy) return
    setBusy(true)
    setFailed(false)
    setResults(null)
    try {
      setResults(await searchPlaces(q, near))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="search"
          aria-label="Search for a place"
          placeholder="Search, like SM Naga"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault() // this sits inside the meet-up and place forms
            void run()
          }}
          className="min-h-11 min-w-0 flex-1 rounded-ctl border border-line-strong bg-deep px-3 text-base text-white placeholder:text-silver/70"
        />
        <Button variant="secondary" loading={busy} onClick={() => void run()} aria-label="Search">
          <Search className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-silver">
          Search isn’t working right now. You can still move the map.
        </p>
      )}
      {results?.length === 0 && (
        <p role="status" className="mt-2 text-sm text-silver">
          No places found. Try adding the city, or move the map instead.
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="mt-2 max-h-48 divide-y divide-line overflow-y-auto rounded-ctl border border-line-strong">
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  setResults(null)
                  onPick(r)
                }}
                className="block min-h-11 w-full px-3 py-2 text-left hover:bg-panel"
              >
                <span className="block text-sm font-medium">{r.name}</span>
                {r.detail && <span className="block text-xs text-silver">{r.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
