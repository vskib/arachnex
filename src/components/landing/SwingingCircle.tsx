import { useEffect, useRef, type CSSProperties, type PointerEvent } from 'react'
import { FrameArt } from '@/components/ui/Avatar'
import type { FrameId } from '@/components/ui/avatarFrames'
import { initials } from '@/utils/formatting'

interface Bob {
  name: string
  /** Where the thread is tied, and how long it is: % of the box. */
  x: number
  length: number
  /** Moves the thread on narrow screens. */
  narrowX: number
  frame: FrameId
}

const BOBS: Bob[] = [
  { name: 'Ben', x: 21, narrowX: 13, length: 48, frame: 'legs' },
  { name: 'Mama', x: 36, narrowX: 34, length: 72, frame: 'burst' },
  { name: 'You', x: 55, narrowX: 60, length: 82, frame: 'suit' },
  { name: 'Ana', x: 74, narrowX: 80, length: 46, frame: 'glitch' },
  { name: 'Papa', x: 87, narrowX: 87, length: 56, frame: 'midnight' },
]

interface State {
  angle: number
  spin: number
  /** Thread length as a share of its resting length, and how fast it changes. */
  reach: number
  pull: number
  delay: number
  held: boolean
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * The circle, hanging from threads. They drop in on load, swing when the page
 * scrolls or a pointer brushes past, and can be grabbed and thrown. Each is a
 * damped pendulum on a springy thread; the loop stops once all are at rest.
 */
export function SwingingCircle({ myFrame }: { myFrame: FrameId }) {
  const box = useRef<HTMLDivElement>(null)
  const threads = useRef<Array<HTMLDivElement | null>>([])
  const states = useRef<State[]>([])
  const wake = useRef<() => void>(() => {})

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true) return
    states.current = BOBS.map((_, i) => ({
      angle: (i % 2 ? -1 : 1) * 0.35,
      spin: 0,
      reach: -0.6,
      pull: 0,
      delay: 0.25 + i * 0.11,
      held: false,
    }))
    let frame = 0
    let last = 0
    const draw = (s: State, i: number) => {
      const el = threads.current[i]
      if (el) el.style.transform = `rotate(${s.angle}rad) translateY(${(s.reach - 1) * 100}%)`
    }
    const tick = (now: number) => {
      const dt = clamp((now - last) / 1000, 0, 0.032)
      last = now
      let moving = false
      states.current.forEach((s, i) => {
        if (s.delay > 0) {
          s.delay -= dt
          moving = true
        } else if (!s.held) {
          const speed = 60 / BOBS[i]!.length // short threads swing faster
          s.spin += (-14 * speed * Math.sin(s.angle) - 0.9 * s.spin) * dt
          s.angle += s.spin * dt
          s.pull += (-120 * (s.reach - 1) - 11 * s.pull) * dt
          s.reach += s.pull * dt
          if (Math.abs(s.angle) + Math.abs(s.spin) + Math.abs(s.reach - 1) + Math.abs(s.pull) > 0.004) moving = true
        }
        draw(s, i)
      })
      frame = moving ? requestAnimationFrame(tick) : 0
    }
    wake.current = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }

    let scrolled = window.scrollY
    const onScroll = () => {
      const delta = clamp(window.scrollY - scrolled, -60, 60)
      scrolled = window.scrollY
      if (scrolled > window.innerHeight) return
      states.current.forEach((s, i) => {
        s.spin += delta * 0.006 * (i % 2 ? -1 : 1)
        s.pull -= delta * 0.012
      })
      wake.current()
    }
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons) return
      threads.current.forEach((el, i) => {
        const s = states.current[i]
        const r = el?.lastElementChild?.getBoundingClientRect()
        if (!s || !r || s.held) return
        if (Math.abs(e.clientY - r.top - r.height / 2) > r.height * 0.7) return
        if (Math.abs(e.clientX - r.left - r.width / 2) > r.width * 0.7) return
        s.spin -= clamp(e.movementX, -30, 30) * 0.016
        wake.current()
      })
    }
    states.current.forEach(draw)
    wake.current()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  const drag = (i: number) => (e: PointerEvent<HTMLElement>) => {
    const s = states.current[i]
    const el = threads.current[i]
    if (!s || !el || !box.current) return
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      s.held = true
      s.delay = 0
    }
    if (!s.held) return
    if (e.type === 'pointerup' || e.type === 'pointercancel') {
      s.held = false
      wake.current()
      return
    }
    const r = box.current.getBoundingClientRect()
    const dx = e.clientX - (r.left + el.offsetLeft)
    const dy = Math.max(1, e.clientY - r.top)
    const angle = clamp(Math.atan2(-dx, dy), -1.35, 1.35)
    s.spin = clamp((angle - s.angle) * 30, -7, 7)
    s.angle = angle
    s.reach = clamp(Math.hypot(dx, dy) / el.offsetHeight, 0.35, 1.3)
    s.pull = 0
    wake.current()
  }

  return (
    <div ref={box} className="sc" aria-hidden="true">
      {BOBS.map((b, i) => (
        <div
          key={b.name}
          ref={(el) => {
            threads.current[i] = el
          }}
          className="sc-thread"
          data-name={b.name}
          style={{ '--x': `${b.x}%`, '--nx': `${b.narrowX}%`, height: `${b.length}%` } as CSSProperties}
        >
          <div
            className="sc-bob"
            onPointerDown={drag(i)}
            onPointerMove={drag(i)}
            onPointerUp={drag(i)}
            onPointerCancel={drag(i)}
          >
            <FrameArt frame={b.name === 'You' ? myFrame : b.frame} />
            <span className="sc-face">{b.name === 'You' ? 'You' : initials(b.name)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
