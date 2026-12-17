import { Bone } from '@/components/ui/Skeleton'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Star } from '@/components/ui/icons'
import { SiteFooter, SiteHeader } from '@/components/landing/SiteChrome'
import { HeroWeb } from '@/components/landing/HeroWeb'
import { ThreadLine } from '@/components/thread/ThreadLine'
import '@/styles/landing.css'
import { fetchPublicAppRatings } from '@/services/appRating'
import type { AppRatingPublicRow } from '@/types/database'

/** What signed-out visitors see at "/". */
export default function Landing() {
  const [ratings, setRatings] = useState<AppRatingPublicRow[]>([])
  const [ratingsLoading, setRatingsLoading] = useState(true)
  useEffect(() => {
    let active = true
    fetchPublicAppRatings()
      .then((rows) => {
        if (active) setRatings(rows)
      })
      .catch(() => {
        if (active) setRatings([])
      })
      .finally(() => {
        if (active) setRatingsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const ratingCount = ratings.length
  const average = ratingCount ? ratings.reduce((sum, row) => sum + row.rating, 0) / ratingCount : 0

  return (
    <div className="site">
      <SiteHeader />
      <main>
        <section className="hero">
          <div className="hero-text">
            <p className="hero-kicker">Safety for your circle</p>
            <h1>
              One thread between you and <em>home.</em>
            </h1>
            <p className="hero-sub">
              See your people, know they arrived, and reach them in one press when something’s wrong.
            </p>
            <Link to="/register" className="site-btn">
              Get started
            </Link>
          </div>
          <HeroWeb />
        </section>

        <section className="features" aria-labelledby="features-title">
          <h2 id="features-title">What it does</h2>
          <ul>
            <li>
              <h3>You choose who sees you</h3>
              <p>Sharing is off until you turn it on, for each circle. Pause or stop any time.</p>
            </li>
            <li>
              <h3>Tie a thread before you go</h3>
              <ThreadLine progress={1} snapped />
              <p>Say when you’ll be home. If you don’t let go by then, the thread snaps and your circle is told to check on you.</p>
            </li>
            <li className="features-sos">
              <h3>SOS in one press</h3>
              <p>
                Your circle sees it in ARACHNEX, or as a notification if they turned those on. It doesn’t reach the police or
                an ambulance. <strong>Call 911 first.</strong>
              </p>
            </li>
          </ul>
        </section>

        <section className="ratings" aria-labelledby="app-ratings-title">
          <div>
            <h2 id="app-ratings-title">Rated by the people using ARACHNEX</h2>
            {ratingsLoading ? (
              <div className="ratings-summary" role="status">
                <span className="sr-only">Loading ratings</span>
                <Bone className="h-10 w-48" />
              </div>
            ) : ratingCount > 0 ? (
              <p className="ratings-summary">
                <strong>{average.toFixed(1)}</strong>
                <span aria-label={`${average.toFixed(1)} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Star key={value} fill={value <= Math.round(average) ? 'currentColor' : 'none'} aria-hidden="true" />
                  ))}
                </span>
                <small>Latest {ratingCount} ratings</small>
              </p>
            ) : (
              <p className="ratings-summary">Be the first to leave a rating.</p>
            )}
            <Link to="/login" className="site-btn">Sign in to rate</Link>
          </div>
          <div className="rating-list" aria-live="polite">
            {ratings.slice(0, 3).map((row) => (
              <article key={`${row.masked_username}-${row.updated_at}`}>
                <div className="rating-stars" aria-label={`${row.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Star key={value} fill={value <= row.rating ? 'currentColor' : 'none'} aria-hidden="true" />
                  ))}
                </div>
                <strong>{row.masked_username}</strong>
                <time dateTime={row.updated_at}>
                  {new Date(row.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </time>
              </article>
            ))}
          </div>
        </section>

        <section className="start">
          <div>
            <h2>Start with the people you’d call first</h2>
            <p>It runs in the browser. On iPhone and Android you can add it to your Home Screen.</p>
            <Link to="/register" className="site-btn">
              Create an account
            </Link>
          </div>
          <ol>
            <li>
              <h3>Make a circle</h3>
              <p>One for family, another for friends. They never see each other.</p>
            </li>
            <li>
              <h3>Send the link or the code</h3>
              <p>
                It stops working after the time and number of people you set. Got one already?{' '}
                <Link to="/invite">Enter your code</Link>.
              </p>
            </li>
            <li>
              <h3>Let them choose</h3>
              <p>Joining doesn’t share anyone’s location. Each person turns that on for themselves.</p>
            </li>
          </ol>
        </section>

        <p className="law">
          Tracking someone in secret can be a crime. <Link to="/terms#consent">Read the laws that apply</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
