import { useId, type CSSProperties } from 'react'
import { BRAND_COLORS, FULL_LOGO, nodePositions, polar, sweepPath } from './logoGeometry'

const C = 32
const OUTER = 30
const { rings, sag, strokeWidth, nodeRadius } = FULL_LOGO
const SPOKES = [0, 1, 2, 3, 4, 5, 6, 7]

/** One thread of a ring, between spoke `i` and the next. */
function segmentPath(radius: number, i: number) {
  const a = polar(C, C, radius, i)
  const b = polar(C, C, radius, i + 1)
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  return `M${a.x} ${a.y}Q${mx + (C - mx) * sag} ${my + (C - my) * sag} ${b.x} ${b.y}`
}

/** Where a piece flies in from: `distance` out along `spoke`, turned by `turn` degrees. */
function from(spoke: number, distance: number, turn: number) {
  const { x, y } = polar(0, 0, distance, spoke)
  return { '--ax-x': `${x}px`, '--ax-y': `${y}px`, '--ax-turn': `${turn}deg` } as CSSProperties
}

/** The ARACHNEX mark putting itself together, then scanning. Timings are in index.css. */
export function AssemblingLogo({ size }: { size: number }) {
  const gid = useId()
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="ax-assemble" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={gid} cx={C} cy={C} r={OUTER} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={BRAND_COLORS.sweep} stopOpacity="0.05" />
          <stop offset="1" stopColor={BRAND_COLORS.sweep} stopOpacity="0.45" />
        </radialGradient>
      </defs>
      <path className="ax-sweep" d={sweepPath(C, C, OUTER)} fill={`url(#${gid})`} />
      <g fill="none" stroke={BRAND_COLORS.line} strokeWidth={strokeWidth} strokeLinecap="round">
        {SPOKES.map((i) => {
          const p = polar(C, C, OUTER, i)
          return <path key={i} className="ax-piece" style={from(i, 34, 140)} strokeOpacity={0.55} d={`M${C} ${C}L${p.x} ${p.y}`} />
        })}
        {rings.map((f, k) =>
          SPOKES.map((i) => (
            <path key={`${k}-${i}`} className="ax-piece" style={from(i + 0.5, 22 + k * 12, k === 1 ? -200 : 200)} d={segmentPath(OUTER * f, i)} />
          )),
        )}
      </g>
      <g fill={BRAND_COLORS.node}>
        {nodePositions(C, C, OUTER, rings).map((p, i) => (
          <circle key={i} className="ax-pop" style={{ '--ax-at': `${1.55 + i * 0.12}s` } as CSSProperties} cx={p.x} cy={p.y} r={nodeRadius} />
        ))}
      </g>
      <circle className="ax-pop" style={{ '--ax-at': '1.4s' } as CSSProperties} cx={C} cy={C} r={nodeRadius * 1.25} fill="var(--color-abyss)" stroke={BRAND_COLORS.core} strokeWidth={strokeWidth} />
      <circle className="ax-pulse" cx={C} cy={C} r={3} fill="none" stroke={BRAND_COLORS.core} strokeWidth={strokeWidth} opacity={0} />
    </svg>
  )
}
