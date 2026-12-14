import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Star } from 'lucide-react'
import { SiteFooter, SiteHeader } from '@/components/landing/SiteChrome'
import { TownMap, type Time } from '@/components/landing/TownMap'
import { ThreadLine } from '@/components/thread/ThreadLine'
import { LAWS, type LawId } from '@/legal/laws'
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

const LAW_NOTES: Array<{ id: LawId; text: string }> = [
  {
    id: 'privacy',
    text: 'Your personal information needs a lawful reason to be used, such as your consent. You can ask to see it, correct it and have it erased.',
  },
  {
    id: 'vawc',
    text: 'Stalking or following a woman or her child is violence when a husband, partner or ex does it.',
  },
  { id: 'safeSpaces', text: 'Cyberstalking is listed among the acts of gender-based online sexual harassment.' },
  { id: 'cybercrime', text: 'Opening someone else’s account without the right to is illegal access.' },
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

        <section className="switch">
          <div>
            <h2>You hold the switch</h2>
            <p>
              Sharing starts switched off, and you set it for each circle. Your family can see you while your barkada can’t.
            </p>
          </div>
          <table>
            <thead>
              <tr>
                <th scope="col">Your choice</th>
                <th scope="col">Your circle sees</th>
                <th scope="col">We keep</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Share</th>
                <td>Your pin, moving as you do. If your phone goes quiet, when you were last seen.</td>
                <td>Your latest location only. The next one replaces it.</td>
              </tr>
              <tr>
                <th scope="row">Pause</th>
                <td>That you’ve paused. You’re not on the map.</td>
                <td>Your last location, hidden from everyone.</td>
              </tr>
              <tr>
                <th scope="row">Stop</th>
                <td>That you’re not sharing.</td>
                <td>No location. It’s erased.</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="tie">
          <div>
            <h2>Tie a thread before you go</h2>
            <p>
              Walking home late? Say when you’ll be there, and where if you like. Let go of the thread when you arrive. Your
              circle sees what you typed, not your location.
            </p>
          </div>
          <div className="tie-ends">
            <figure>
              <ThreadLine progress={0.72} snapped={false} />
              <figcaption>
                <strong>You arrive at 9:12.</strong> You let go, and your circle sees you’re safe.
              </figcaption>
            </figure>
            <figure>
              <ThreadLine progress={1} snapped />
              <figcaption>
                <strong>It’s 9:30 and you haven’t.</strong> The thread snaps, and their apps tell them to check on you, even
                if your phone has died. They see it in ARACHNEX, or as a notification if they turned those on.
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="sos">
          <h2>SOS alerts your circle. Call 911 first.</h2>
          <div>
            <p>
              Press SOS and everyone in the circle who has ARACHNEX open gets the alert, with your location if you’re
              sharing it. You can see who has read it.
            </p>
            <p>
              It doesn’t reach the police or an ambulance, and someone whose app is closed won’t see it until they open it.
            </p>
          </div>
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
            {ratings.map((row) => (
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

        <section className="law" id="law">
          <div>
            <h2>Tracking someone in secret can be a crime</h2>
            <p>
              ARACHNEX only works when the other person agrees. These Philippine laws protect them, and you. Our{' '}
              <Link to="/terms">user agreement</Link> and <Link to="/privacy">privacy policy</Link> explain how we follow
              them.
            </p>
          </div>
          <dl>
            {LAW_NOTES.map(({ id, text }) => (
              <div key={id}>
                <dt>
                  <a href={LAWS[id].url}>{LAWS[id].name}</a>
                  <span>{LAWS[id].number}</span>
                </dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
