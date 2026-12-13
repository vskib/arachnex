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
  { name: 'Mama', spoke: 0, radius: 410, frame: 'legs' },
  { name: 'Papa', spoke: 2, radius: 410, frame: 'web' },
  { name: 'Ana', spoke: 4, radius: 330, frame: 'midnight' },
  { name: 'Ben', spoke: 6, radius: 410, frame: 'web' },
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

const at = (p: Person) => (p.spoke === null ? { x: C, y: C } : polar(C, C, p.radius, p.spoke))

const spoke = (i: number) => {
  const end = polar(C, C, OUTER, i)
  return `M${C} ${C}L${end.x} ${end.y}`
}

export function LivingWeb({ scene, myFrame }: { scene: Scene; myFrame: FrameId }) {
  const source = PEOPLE.find((p) => p.name === SOURCE[scene])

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
              d={spoke(i)}
              pathLength={1}
              style={{ animationDelay: `${i * 45}ms` }}
            />
          ))}
        </g>
        {source && (
          <g key={scene} className="lw-signals">
            {PEOPLE.filter((p) => p.spoke !== null).map((p) => {
              const end = at(p)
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
      </svg>
      {PEOPLE.map((p, i) => {
        const { x, y } = at(p)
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
