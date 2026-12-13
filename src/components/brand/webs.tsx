import { web } from './webGeometry'

const WIDE = web(1010, 330, [46, 100, 168, 252, 354, 478, 628, 810, 1030, 1300, 1620], 20, 0.09)

/** The red web behind headlines. It spins outwards once, on load. */
export function RedWeb() {
  return (
    <svg className="red-web red-web--spin" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {WIDE.spokes.map((d) => (
        <path key={d} d={d} pathLength={1} />
      ))}
      {WIDE.rings.map((d, i) => (
        <path key={d} d={d} pathLength={1} style={{ animationDelay: `${150 + i * 70}ms` }} />
      ))}
    </svg>
  )
}

const CORNER = web(400, 0, [30, 66, 108, 158, 216, 282, 356], 20, 0.09)

/** The same web, strung across the top right corner of a page. Doesn't move. */
export function CornerWeb() {
  return (
    <svg className="red-web corner-web" viewBox="0 0 400 360" aria-hidden="true">
      {[...CORNER.spokes, ...CORNER.rings].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
