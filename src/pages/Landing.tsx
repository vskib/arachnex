import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Star } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/landing/SiteChrome'
import { TownMap, type Time } from '@/components/landing/TownMap'
import { ThreadLine } from '@/components/thread/ThreadLine'
import '@/styles/landing.css'
import { fetchPublicAppRatings } from '@/services/appRating'
import type { AppRatingPublicRow } from '@/types/database'

const DAY: Array<{ time: Time; clock: string; title: string; body: string }> = [
  {
    time: 'morning',
    clock: '7:10 am',
    title: 'Everyone’s on the way',
    body: 'Papa, Ana and Ben share with you, so you see them move.',
  },
  {
    time: 'noon',
    clock: '12:30 pm',
    title: 'Ana checks in',
    body: 'One tap tells the whole circle she’s fine. A check-in doesn’t send a location.',
  },
  {
    time: 'evening',
    clock: '5:45 pm',
    title: 'Ben pauses',
    body: 'He’s off your map straight away. Only he can turn it back on.',
  },
  {
    time: 'night',
    clock: '9:00 pm',
    title: 'Everyone’s home',
    body: 'And nobody had to text “where are you?”',
  },
]

/** What signed-out visitors see at "/". */
export default function Landing() {
  const [time, setTime] = useState<Time>('morning')
  const [ratings, setRatings] = useState<AppRatingPublicRow[]>([])
  const [ratingsLoading, setRatingsLoading] = useState(true)
  const moment = DAY.find((d) => d.time === time)!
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
            <h1>Know when everyone’s home.</h1>
            <p>
              ARACHNEX is a private map for your family and close friends. You invite each person, and each person decides
              when to be on it.
            </p>
            <Link to="/register" className="site-btn">
              Create an account
            </Link>
          </div>

          <div className="day">
            <TownMap time={time} />
            <div className="day-panel">
              <fieldset>
                <legend className="sr-only">See the map at another time of day</legend>
                {DAY.map((d) => (
                  <label key={d.time}>
                    <input
                      type="radio"
                      name="time"
                      value={d.time}
                      checked={d.time === time}
                      onChange={() => setTime(d.time)}
                      className="sr-only"
                    />
                    {d.clock}
                  </label>
                ))}
              </fieldset>
              <p aria-live="polite">
                <strong>{moment.title}.</strong> {moment.body}
              </p>
            </div>
          </div>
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
              <p className="ratings-summary">Loading ratings…</p>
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
