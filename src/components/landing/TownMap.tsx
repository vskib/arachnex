import { useEffect, useRef } from 'react'
import { frameShapes, type FrameId } from '@/components/ui/avatarFrames'
import { initials } from '@/utils/formatting'

/**
 * A made-up town, drawn rather than loaded: real map tiles would send every
 * visitor's address to the map host before they've signed up for anything.
 */
export type Time = 'morning' | 'noon' | 'evening' | 'night'

type Point = [number, number]

// The street grid is laid out square, then the whole town is turned a little.
const TURN = -7
const CENTRE: Point = [450, 400]
const turned = ([x, y]: Point): Point => {
  const a = (TURN * Math.PI) / 180
  const dx = x - CENTRE[0]
  const dy = y - CENTRE[1]
  return [CENTRE[0] + dx * Math.cos(a) - dy * Math.sin(a), CENTRE[1] + dx * Math.sin(a) + dy * Math.cos(a)]
}

const MAIN = ['M290 -120V960', 'M650 -120V960', 'M-120 300H1020', 'M-120 520H1020', 'M650 300L1020 60', 'M-120 60L290 215']
const MINOR = [
  'M110 138V590', 'M200 215V520', 'M380 -120V590', 'M470 60V520', 'M560 -120V300', 'M560 390V590', 'M740 60V590', 'M840 178V520', 'M930 -120V590',
  'M-120 390H650', 'M-120 455H290', 'M380 455H1020', 'M-120 -20H650', 'M290 60H1020', 'M290 130H840', 'M110 215H560', 'M650 215H1020',
  'M110 720V960', 'M200 760V960', 'M380 750V960', 'M470 740V960', 'M560 730V960', 'M760 720V960', 'M-120 800H1020', 'M470 740H760',
]
const PARKS = ['M479 139H551V206H479Z', 'M749 399H831V446H749Z', 'M120 529H281V584H120Z', 'M570 740H641V791H570Z']
const RIVER = 'M-60 640C120 560 210 700 400 690S660 590 960 560'

/** Building plots: a fixed pattern, so the town never changes between visits. */
const PLOTS = (() => {
  const xs = [-60, 20, 110, 200, 290, 380, 470, 560, 650, 740, 840, 930]
  const ys = [-20, 60, 130, 215, 300, 390, 455, 520, 590]
  let d = ''
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const right = xs[i + 1]! - 12
      const height = (ys[j + 1]! - ys[j]! - 30) / 2
      for (const top of [ys[j]! + 12, ys[j]! + 18 + height]) {
        let x = xs[i]! + 12
        while (x < right - 8) {
          const w = Math.min(10 + next() * 24, right - x)
          if (next() > 0.22) d += `M${x.toFixed(1)} ${top.toFixed(1)}h${w.toFixed(1)}v${height.toFixed(1)}h${(-w).toFixed(1)}Z`
          x += w + 4
        }
      }
    }
  }
  return d
})()

const HOME = turned([470, 390])
const PLACES: Array<{ name: string; at: Point }> = [
  { name: 'Work', at: turned([200, 215]) },
  { name: 'School', at: turned([740, 130]) },
  { name: 'Practice', at: turned([650, 740]) },
]

interface Person {
  name: string
  frame: FrameId
  /** Streets taken from home. */
  route: Point[]
  /** Where they stand when home, so nobody covers anybody. */
  slot: Point
}

const PEOPLE: Person[] = [
  { name: 'Papa', frame: 'legs', route: [[470, 390], [290, 390], [290, 215], [200, 215]], slot: [-62, -34] },
  { name: 'Ana', frame: 'web', route: [[470, 390], [470, 300], [650, 300], [650, 130], [740, 130]], slot: [62, -34] },
  { name: 'Ben', frame: 'midnight', route: [[470, 390], [470, 520], [650, 520], [650, 740]], slot: [0, 74] },
].map((p) => ({ ...p, route: (p.route as Point[]).map(turned) }) as Person)

/** How far along their route each person is: 0 home, 1 there. */
const WHERE: Record<Time, [papa: number, ana: number, ben: number]> = {
  morning: [0.66, 0.52, 0.4],
  noon: [1, 1, 1],
  evening: [0.4, 0.3, 1],
  night: [0, 0, 0],
}

function along(route: Point[], t: number): Point {
  const lengths = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i]![0], p[1] - route[i]![1]))
  let left = t * lengths.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lengths.length; i++) {
    const length = lengths[i]!
    if (left <= length || i === lengths.length - 1) {
      const f = Math.min(1, left / length)
      const [a, b] = [route[i]!, route[i + 1]!]
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
    }
    left -= length
  }
  return route[0]!
}

function position(p: Person, t: number): Point {
  const [x, y] = along(p.route, t)
  const atHome = Math.max(0, 1 - t * 5)
  return [x + p.slot[0] * atHome, y + p.slot[1] * atHome]
}

/** A thread from home, hanging a little, as a web's does. */
const thread = ([x, y]: Point) => {
  const sag = Math.hypot(x - HOME[0], y - HOME[1]) * 0.12
  return `M${HOME[0]} ${HOME[1]}Q${(HOME[0] + x) / 2} ${(HOME[1] + y) / 2 + sag} ${x} ${y}`
}

function Pin({ name, frame }: { name: string; frame: FrameId }) {
  return (
    <>
      <g transform="scale(0.72)">
        <circle r="34" className="tm-face" />
        {frameShapes(frame).map((s, i) => (
          <path key={i} d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.width} strokeLinejoin="round" />
        ))}
        <circle r="33" className="tm-face" />
      </g>
      <text className="tm-initials" y="6">
        {name === 'You' ? 'You' : initials(name)}
      </text>
    </>
  )
}

const WALK_MS = 1600

export function TownMap({ time, myFrame }: { time: Time; myFrame: FrameId }) {
  const pins = useRef<Array<SVGGElement | null>>([])
  const threads = useRef<Array<SVGPathElement | null>>([])
  const now = useRef<number[]>([...WHERE.morning])

  // Walk everyone along their streets to where they are at the chosen time.
  useEffect(() => {
    const from = [...now.current]
    const to = WHERE[time]
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true
    let start: number | null = null
    let id = 0
    const draw = (f: number) =>
      PEOPLE.forEach((p, i) => {
        const t = from[i]! + (to[i]! - from[i]!) * f
        now.current[i] = t
        const at = position(p, t)
        pins.current[i]?.setAttribute('transform', `translate(${at[0].toFixed(1)} ${at[1].toFixed(1)})`)
        threads.current[i]?.setAttribute('d', thread(at))
      })
    const step = (ms: number) => {
      start ??= ms
      const f = Math.min(1, (ms - start) / WALK_MS)
      draw(f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2)
      if (f < 1) id = requestAnimationFrame(step)
    }
    if (still) draw(1)
    else id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [time])

  return (
    <svg className="tm" data-time={time} viewBox="0 0 900 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x="-400" y="-400" width="1700" height="1600" className="tm-land" />
      <g transform={`rotate(${TURN} ${CENTRE.join(' ')})`}>
        <path d={PLOTS} className="tm-plots" />
        {PARKS.map((d) => (
          <path key={d} d={d} className="tm-park" />
        ))}
      </g>
      <path d={RIVER} className="tm-river" />
      <g transform={`rotate(${TURN} ${CENTRE.join(' ')})`}>
        <path d={MINOR.join('')} className="tm-minor" />
        <path d={MAIN.join('')} className="tm-edge" />
        <path d={MAIN.join('')} className="tm-main" />
      </g>

      {PLACES.map((p) => (
        <g key={p.name} transform={`translate(${p.at.join(' ')})`}>
          <circle r="7" className="tm-place" />
          <text y="-44" className="tm-label">
            {p.name}
          </text>
        </g>
      ))}

      {PEOPLE.map((p, i) => (
        <path
          key={p.name}
          ref={(el) => void (threads.current[i] = el)}
          d={thread(position(p, WHERE.morning[i]!))}
          className="tm-thread"
          data-off={p.name === 'Ben' && time === 'evening'}
        />
      ))}

      <g transform={`translate(${HOME.join(' ')})`}>
        <Pin name="You" frame={myFrame} />
      </g>
      {PEOPLE.map((p, i) => (
        <g
          key={p.name}
          ref={(el) => void (pins.current[i] = el)}
          transform={`translate(${position(p, WHERE.morning[i]!).join(' ')})`}
        >
          <g className="tm-person" data-off={p.name === 'Ben' && time === 'evening'}>
            <Pin name={p.name} frame={p.frame} />
            {p.name === 'Ana' && (
              <g className="tm-note" data-on={time === 'noon'} transform="translate(0 48)">
                <path d="M-62 0H-8L0 -10L8 0H62V34H-62Z" />
                <text y="22">At school</text>
              </g>
            )}
          </g>
        </g>
      ))}
    </svg>
  )
}
