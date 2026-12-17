import { SkeletonForm } from '@/components/ui/Skeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { Star } from '@/components/ui/icons'
import { fetchOwnAppRating, saveOwnAppRating } from '@/services/appRating'
import { describeError } from '@/services/errors'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/Notice'

const FEEDBACK_MAX = 500

export function AppRatingEditor({ userId }: { userId: string }) {
  const [rating, setRating] = useState<number>(0)
  const [hovered, setHovered] = useState<number>(0)
  const [feedback, setFeedback] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<'rating' | 'feedback' | null>(null)

  useEffect(() => {
    let active = true
    fetchOwnAppRating(userId)
      .then((own) => {
        if (!active) return
        setRating(own?.rating ?? 0)
        setFeedback(own?.feedback ?? '')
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

  /** Without `nextFeedback` the saved feedback is kept as it is. */
  async function save(nextRating: number, what: 'rating' | 'feedback', nextFeedback?: string) {
    setSaving(true)
    setError(null)
    setSaved(null)
    try {
      await (nextFeedback === undefined
        ? saveOwnAppRating(userId, nextRating)
        : saveOwnAppRating(userId, nextRating, nextFeedback))
      setRating(nextRating)
      setSaved(what)
    } catch (err) {
      setError(describeError(err))
    } finally {
      setSaving(false)
    }
  }

  // A star tap never touches feedback: not a half-typed draft, and not an
  // empty box after a failed load.
  const rate = (value: number) => {
    setRating(value)
    void save(value, 'rating')
  }

  const send = (e: FormEvent) => {
    e.preventDefault()
    if (rating > 0) void save(rating, 'feedback', feedback.trim())
  }

  return (
    <section className="border-b border-line py-8" aria-labelledby="app-rating">
      <h2 id="app-rating" className="text-xl">Rate ARACHNEX</h2>
      <p className="mt-1 text-sm text-silver">
        Your stars appear on the landing page with your username partly hidden. Feedback is only seen by the ARACHNEX
        developer.
      </p>
      {loading ? (
        <SkeletonForm label="Loading your rating" className="mt-4" />
      ) : (
        <>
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
                onClick={() => rate(value)}
              >
                <Star
                  className="size-7"
                  fill={(hovered || rating) >= value ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
          <form onSubmit={send} className="mt-5">
            <label className="text-sm" htmlFor="app-feedback">
              Feedback or suggestions (optional)
            </label>
            <textarea
              id="app-feedback"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              maxLength={FEEDBACK_MAX}
              rows={4}
              placeholder="What should we fix or add?"
              className="mt-1.5 w-full rounded-ctl border border-line-strong bg-abyss px-3 py-2 text-white placeholder:text-silver/70 focus:border-cyan focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button type="submit" variant="secondary" loading={saving} disabled={saving || rating === 0}>
                Send
              </Button>
              <span className="text-xs text-silver">{`${feedback.length}/${FEEDBACK_MAX}`}</span>
              {rating === 0 && <span className="text-xs text-silver">Pick a star rating first.</span>}
            </div>
          </form>
        </>
      )}
      {saved === 'rating' && <p className="mt-3 text-sm text-cyan" role="status">Your rating is saved.</p>}
      {saved === 'feedback' && <p className="mt-3 text-sm text-cyan" role="status">Your feedback is sent.</p>}
      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
    </section>
  )
}
