import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { fetchOwnAppRating, saveOwnAppRating } from '@/services/appRating'
import { describeError } from '@/services/errors'
import { Notice } from '@/components/ui/Notice'

export function AppRatingEditor({ userId }: { userId: string }) {
  const [rating, setRating] = useState<number>(0)
  const [hovered, setHovered] = useState<number>(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let active = true
    fetchOwnAppRating(userId)
      .then((own) => {
        if (active) setRating(own?.rating ?? 0)
      })
      .catch((err) => {
        if (active) setError(describeError(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [userId])

  async function submit(nextRating: number) {
    setRating(nextRating)
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      await saveOwnAppRating(userId, nextRating)
      setSaved(true)
    } catch (err) {
      setError(describeError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="border-b border-line py-8" aria-labelledby="app-rating">
      <h2 id="app-rating" className="text-xl">Rate ARACHNEX</h2>
      <p className="mt-1 text-sm text-silver">Your username will appear on the landing page with its middle hidden.</p>
      {loading ? (
        <p className="mt-4 text-sm text-silver">Loading your rating…</p>
      ) : (
        <div className="mt-4 flex items-center gap-1" role="group" aria-label="App rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              disabled={saving}
              className="grid size-10 place-items-center rounded-control"
              aria-label={`${value} star${value === 1 ? '' : 's'}`}
              aria-pressed={rating === value}
              onMouseEnter={() => setHovered(value)}
              onMouseLeave={() => setHovered(0)}
              onFocus={() => setHovered(value)}
              onBlur={() => setHovered(0)}
              onClick={() => void submit(value)}
            >
              <Star
                className="size-7"
                fill={(hovered || rating) >= value ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      )}
      {saved && <p className="mt-3 text-sm text-cyan" role="status">Your rating is saved.</p>}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </section>
  )
}
