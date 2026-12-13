import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { RedWeb } from '@/components/brand/webs'
import { HangingCircle } from '@/components/landing/HangingCircle'
import { LivingWeb, type Scene } from '@/components/landing/LivingWeb'
import { Sunrise } from '@/components/landing/Sunrise'
import { FramePicker } from '@/components/profile/FramePicker'
import { Avatar } from '@/components/ui/Avatar'
import type { FrameId } from '@/components/ui/avatarFrames'
import '@/styles/landing.css'

const STORY: Array<{ scene: Scene; title: string; body: string; note?: string }> = [
  {
    scene: 'live',
    title: 'See everyone on one map',
    body: 'Share your location with a circle and watch each other move as it happens. When someone’s phone goes quiet, the map says how long ago they were last seen.',
  },
  {
    scene: 'checkin',
    title: 'Say you’re home with one tap',
    body: 'A check-in tells your whole circle you’re OK. It doesn’t send your location, so it works even when you’re not sharing.',
  },
  {
    scene: 'pause',
    title: 'Step back whenever you want',
    body: 'Sharing is off until you turn it on, and you choose for each circle. Pause it and you disappear from their map straight away.',
  },
  {
    scene: 'sos',
    title: 'Send one alert to your whole circle',
    body: 'An SOS shows up for everyone in the circle who has ARACHNEX open, with your last shared location. You can see who has read it.',
    note: 'It doesn’t contact emergency services. In danger, call your local emergency number first.',
  },
]

/** What signed-out visitors see at "/". */
export default function Landing() {
  const [scene, setScene] = useState<Scene>('live')
  // The story's web is spun when it's first reached, not while off screen.
  const [reached, setReached] = useState(() => !('IntersectionObserver' in window))
  const [frame, setFrame] = useState<FrameId>('suit')
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!('IntersectionObserver' in window) || !stageRef.current) return
    // A section is "being read" when it crosses a line in the lower middle.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          setReached(true)
          setScene((e.target as HTMLElement).dataset.step as Scene)
        }
      },
      { rootMargin: '-64% 0px -35% 0px' },
    )
    stageRef.current.querySelectorAll('[data-step]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="landing">
      <main>
        <section className="hero">
          <RedWeb />
          <header className="hero-header">
            <Logo size={28} className="hero-logo" />
            <Link to="/login" className="inline-flex min-h-11 items-center rounded-ctl px-3 font-medium hover:underline">
              Sign in
            </Link>
          </header>
          <HangingCircle myFrame={frame} />
          <div className="hero-text">
            <h1>
              Stay connected. <br />
              Stay close.
            </h1>
            <div className="hero-row">
              <p className="landing-lede">
                ARACHNEX is a private map for your family and closest friends. Nobody gets in without an invitation.
              </p>
              <Link to="/register" className="landing-btn landing-btn--primary">
                Create an account
              </Link>
            </div>
          </div>
        </section>

        <div ref={stageRef} className="stage">
          <div className="stage-web">{reached && <LivingWeb scene={scene} myFrame={frame} />}</div>
          <div className="stage-story">
            {STORY.map((s) => (
              <section key={s.scene} data-step={s.scene} className="stage-step">
                <h2>{s.title}</h2>
                <p className="landing-lede">{s.body}</p>
                {s.note && <p className="stage-note">{s.note}</p>}
              </section>
            ))}
          </div>
        </div>

        <section className="borders">
          <div className="borders-preview" aria-hidden="true">
            <Avatar name="Me" frame={frame} size={220} />
          </div>
          <div>
            <h2>Pick your border</h2>
            <p className="landing-lede mb-6">
              It goes around your photo or initials, and your circle sees it on the map. Try one here, then choose yours in
              your profile.
            </p>
            <FramePicker name="Me" value={frame} onChange={setFrame} />
          </div>
        </section>

        <section className="dawn">
          <div className="dawn-text">
            <h2>Start with the people you’d call first</h2>
            <p className="landing-lede">
              Create a circle and send each person a private link. ARACHNEX runs in the browser, and you can add it to your
              Home Screen on iPhone and Android.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/register" className="landing-btn landing-btn--primary">
                Create an account
              </Link>
              <Link to="/login" className="landing-btn landing-btn--outline">
                Sign in
              </Link>
            </div>
            <p className="mt-6 max-w-md text-sm">
              Been invited? Open the link you were sent, or{' '}
              <Link to="/invite" className="underline">
                enter your code
              </Link>
              . You’ll sign in first, then join that circle.
            </p>
          </div>
          <Sunrise />
        </section>
      </main>
    </div>
  )
}
