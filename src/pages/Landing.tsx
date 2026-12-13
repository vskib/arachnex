import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Logo } from '@/components/brand/Logo'
import { LivingWeb, type Scene } from '@/components/landing/LivingWeb'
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

const PRIMARY =
  'inline-flex min-h-12 items-center rounded-ctl bg-signal px-6 font-medium text-white transition-colors hover:bg-signal-hover'
const SECONDARY =
  'inline-flex min-h-12 items-center rounded-ctl border border-line-strong bg-abyss/70 px-6 font-medium text-white transition-colors hover:border-cyan'

/** What signed-out visitors see at "/". One web, which acts out each section. */
export default function Landing() {
  const [scene, setScene] = useState<Scene>('idle')
  const storyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!('IntersectionObserver' in window) || !storyRef.current) return
    // A section is "being read" when it crosses a line in the lower middle.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setScene((e.target as HTMLElement).dataset.scene as Scene)
      },
      { rootMargin: '-64% 0px -35% 0px' },
    )
    storyRef.current.querySelectorAll('[data-scene]').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="landing">
      <header className="landing-header">
        <Logo size={28} />
        <Link to="/login" className="inline-flex min-h-11 items-center rounded-ctl px-3 text-sm font-medium hover:text-cyan">
          Sign in
        </Link>
      </header>

      <main>
        <div className="landing-stage">
          <div className="landing-web">
            <LivingWeb scene={scene} />
          </div>

          <div ref={storyRef} className="landing-story">
            <section data-scene="idle" className="landing-hero">
              <h1>
                Stay connected. <br />
                Stay close.
              </h1>
              <p className="landing-lede">
                ARACHNEX is a private map for your family and closest friends. Nobody gets in without an invitation.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/register" className={PRIMARY}>
                  Create an account
                </Link>
                <Link to="/login" className={SECONDARY}>
                  Sign in
                </Link>
              </div>
            </section>

            {STORY.map((s) => (
              <section key={s.scene} data-scene={s.scene} className="landing-step">
                <h2>{s.title}</h2>
                <p className="landing-lede">{s.body}</p>
                {s.note && <p className="mt-4 max-w-md border-l-2 border-alert pl-3 text-sm">{s.note}</p>}
              </section>
            ))}
          </div>
        </div>

        <section className="landing-end">
          <h2>Start with the people you’d call first</h2>
          <p className="landing-lede">
            Create a circle and send each person a private link. ARACHNEX runs in the browser, and you can add it to your
            Home Screen on iPhone and Android.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/register" className={PRIMARY}>
              Create an account
            </Link>
            <Link to="/login" className={SECONDARY}>
              Sign in
            </Link>
          </div>
          <p className="mt-6 text-sm text-silver">Been invited? Open the link you were sent, and we’ll take you straight to that circle.</p>
        </section>
      </main>
    </div>
  )
}
