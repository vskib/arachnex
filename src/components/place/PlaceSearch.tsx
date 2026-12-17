import { SkeletonRows } from '@/components/ui/Skeleton'
import { useEffect, useRef, useState } from 'react'
import { Search } from '@/components/ui/icons'
import { searchPlaces, type PlaceResult } from '@/services/placeSearch'

interface PlaceSearchProps {
  /** Results near here come first. */
  near: { latitude: number; longitude: number } | null
  onPick: (result: PlaceResult) => void
}

/** Finds places in Camarines Sur as you type. */
export function PlaceSearch({ near, onPick }: PlaceSearchProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [searching, setSearching] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const lat = near?.latitude
  const lng = near?.longitude

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) return
    let stale = false
    timer.current = setTimeout(() => {
      setSearching(true)
      searchPlaces(q, lat !== undefined && lng !== undefined ? { latitude: lat, longitude: lng } : null).then(
        (found) => {
          if (stale) return
          setSearching(false)
          setFailed(false)
          setResults(found)
        },
        () => {
          if (stale) return
          setSearching(false)
          setFailed(true)
        },
      )
    }, 300)
    return () => {
      clearTimeout(timer.current)
      stale = true
      setSearching(false)
    }
    // Only typing searches: the map moving shouldn't bring a closed list back.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  return (
    <div>
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-silver" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search for a place"
          placeholder="Search Camarines Sur, like SM Naga"
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (e.target.value.trim().length < 2) {
              setResults(null)
              setFailed(false)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault() // this sits inside the meet-up and place forms
          }}
          className="min-h-11 w-full rounded-ctl border border-line-strong bg-deep pr-3 pl-10 text-base text-white placeholder:text-silver/70"
        />
      </label>
      {searching && !results && !failed && <SkeletonRows label="Searching" className="mt-3" />}
      {failed && (
        <p role="alert" className="mt-2 text-sm text-silver">
          Search couldn’t load. Check your connection, or move the map instead.
        </p>
      )}
      {results?.length === 0 && (
        <p role="status" className="mt-2 text-sm text-silver">
          No places found in Camarines Sur. Try another name, or move the map instead.
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="mt-2 max-h-48 divide-y divide-line overflow-y-auto rounded-ctl border border-line-strong">
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => {
                  clearTimeout(timer.current)
                  setResults(null)
                  onPick(r)
                }}
                className="block min-h-11 w-full px-3 py-2 text-left hover:bg-panel"
              >
                <span className="block text-sm font-medium">{r.name}</span>
                <span className="block text-xs text-silver">{r.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
