import { useCallback, useEffect, useRef } from 'react'
import { polar, ringPath } from '@/components/brand/logoGeometry'
import { FrameArt } from '@/components/ui/Avatar'
import type { FrameId } from '@/components/ui/avatarFrames'
import { initials } from '@/utils/formatting'

/** What the web is acting out; follows the section being read. */
export type Scene = 'live' | 'checkin' | 'pause' | 'sos'

const C = 500
const RINGS = [90, 170, 250, 330, 410, 490]
const FAR_RINGS = [610, 750, 920, 1120]
const OUTER = 490
const SPOKES = [0, 1, 2, 3, 4, 5, 6, 7]

interface Person {
  name: string
  /** Null: at the centre. */
  spoke: number | null
  radius: number
  frame: FrameId
}

const PEOPLE: Person[] = [
  { name: 'You', spoke: null, radius: 0, frame: 'suit' },
  { name: 'Mama', spoke: 0, radius: 410, frame: 'burst' },
  { name: 'Papa', spoke: 2, radius: 410, frame: 'midnight' },
  { name: 'Ana', spoke: 4, radius: 280, frame: 'glitch' },
  { name: 'Ben', spoke: 6, radius: 410, frame: 'legs' },
]

/** Who sets off a signal in a scene. It runs to you, then out to the others. */
const SOURCE: Partial<Record<Scene, string>> = { checkin: 'Papa', sos: 'Mama' }

type Look = { state: 'live' | 'stale' | 'sos'; label?: string }

function lookOf(name: string, scene: Scene): Look {
  if (scene === 'sos' && name === 'Mama') return { state: 'sos', label: 'SOS' }
  if (scene === 'checkin' && name === 'Papa') return { state: 'live', label: '“Home safe”' }
  if (scene === 'pause' && name === 'You') return { state: 'stale', label: 'Paused' }
  if (scene === 'live' && name !== 'You') {
    return name === 'Ben' ? { state: 'stale', label: 'Last seen 2 h ago' } : { state: 'live', label: 'Live' }
  }
  return { state: 'live' }
}

const at = (p: Person, scene: Scene) => {
  if (p.spoke === null) return { x: C, y: C }
  // Ana is the one on the move.
  return polar(C, C, p.name === 'Ana' && scene !== 'live' ? 370 : p.radius, p.spoke)
}

/** A spoke as a curve, pushed sideways by `bend` like a plucked string. */
function spoke(i: number, bend = 0): string {
  const end = polar(C, C, OUTER, i)
  const nx = -(end.y - C) / OUTER
  const ny = (end.x - C) / OUTER
  return `M${C} ${C}Q${((C + end.x) / 2 + nx * bend).toFixed(1)} ${((C + end.y) / 2 + ny * bend).toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`
}

const prefersStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Damped vibration of the eight spokes. Runs only while something moves. */
function usePluck() {
  const paths = useRef<Array<SVGPathElement | null>>([])
  const plucks = useRef(new Map<number, { start: number; size: number }>())
  const frame = useRef(0)

  const pluck = useCallback((i: number, size: number) => {
    if (prefersStill()) return
    plucks.current.set(i, { start: performance.now(), size })
    if (frame.current) return
    const tick = (now: number) => {
      for (const [k, p] of plucks.current) {
        const t = Math.max(0, now - p.start) / 1000
        const strength = p.size * Math.exp(-2.6 * t)
        const done = strength < 0.4
        paths.current[k]?.setAttribute('d', spoke(k, done ? 0 : strength * Math.sin(t * 30)))
        if (done) plucks.current.delete(k)
      }
      frame.current = plucks.current.size > 0 ? requestAnimationFrame(tick) : 0
    }
    frame.current = requestAnimationFrame(tick)
  }, [])

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
    },
    [],
  )
  return { paths, pluck }
}

export function LivingWeb({ scene, myFrame }: { scene: Scene; myFrame: FrameId }) {
  const { paths, pluck } = usePluck()
  const source = PEOPLE.find((p) => p.name === SOURCE[scene])

  useEffect(() => {
    if (source?.spoke == null) return
    pluck(source.spoke, 60)
    const id = setTimeout(() => {
      for (const p of PEOPLE) if (p.spoke !== null && p !== source) pluck(p.spoke, 34)
    }, 700)
    return () => clearTimeout(id)
  }, [source, pluck])

  return (
    <div className="lw" data-scene={scene} aria-hidden="true">
      <svg viewBox="0 0 1000 1000" className="lw-web">
        <g className="lw-far">
          {FAR_RINGS.map((r) => (
            <path key={r} d={ringPath(C, C, r, 0.08)} />
          ))}
          {SPOKES.map((i) => {
            const a = polar(C, C, OUTER, i)
            const b = polar(C, C, 1300, i)
            return <path key={i} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} />
          })}
        </g>
        <g className="lw-rings">
          {RINGS.map((r, i) => (
            <path key={r} d={ringPath(C, C, r, 0.1)} pathLength={1} style={{ animationDelay: `${350 + i * 130}ms` }} />
          ))}
        </g>
        <g className="lw-spokes">
          {SPOKES.map((i) => (
            <path
              key={i}
              ref={(el) => {
                paths.current[i] = el
              }}
              d={spoke(i)}
              pathLength={1}
              style={{ animationDelay: `${i * 45}ms` }}
            />
          ))}
        </g>
        {source && (
          <g key={scene} className="lw-signals">
            {PEOPLE.filter((p) => p.spoke !== null).map((p) => {
              const end = at(p, scene)
              const inward = p === source
              return (
                <path
                  key={p.name}
                  d={inward ? `M${end.x} ${end.y}L${C} ${C}` : `M${C} ${C}L${end.x} ${end.y}`}
                  pathLength={1}
                  style={{ animationDelay: inward ? '0ms' : '650ms' }}
                />
              )
            })}
          </g>
        )}
        {/* Wide invisible strokes, so running a pointer across a thread plucks it. */}
        <g className="lw-touch">
          {SPOKES.map((i) => (
            <path key={i} d={spoke(i)} onPointerEnter={() => pluck(i, 46)} />
          ))}
        </g>
      </svg>
      {PEOPLE.map((p, i) => {
        const { x, y } = at(p, scene)
        const look = lookOf(p.name, scene)
        return (
          <div
            key={p.name}
            className="lw-person"
            data-state={look.state}
            style={{ left: `${x / 10}%`, top: `${y / 10}%`, animationDelay: `${1150 + i * 110}ms` }}
          >
            {look.state === 'live' && (
              <FrameArt frame={p.name === 'You' ? myFrame : p.frame} className="lw-frame" />
            )}
            <span className="lw-face">{p.name === 'You' ? 'You' : initials(p.name)}</span>
            <span className="lw-tag">
              {p.name !== 'You' && <span>{p.name}</span>}
              {look.label && <span className="lw-label">{look.label}</span>}
            </span>
          </div>
        )
      })}
    </div>
  )
}
