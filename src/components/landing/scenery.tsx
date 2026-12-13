import { useEffect, useRef, useState } from 'react'

/** A web of any size: `count` spokes, with rings that sag between them. */
function web(cx: number, cy: number, radii: number[], count: number, sag = 0.1) {
  const at = (r: number, i: number) => {
    const a = ((i + 0.35) * 2 * Math.PI) / count
    return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`
  }
  const ids = Array.from({ length: count }, (_, i) => i)
  const outer = radii[radii.length - 1]!
  return {
    spokes: ids.map((i) => `M${cx} ${cy}L${at(outer, i)}`),
    rings: radii.map(
      (r) => `M${at(r, 0)}${ids.map((i) => `Q${at(r * (1 - sag), i + 0.5)} ${at(r, i + 1)}`).join('')}`,
    ),
  }
}

const SUIT = web(1010, 330, [46, 100, 168, 252, 354, 478, 628, 810, 1030, 1300, 1620], 20, 0.09)

/** The stitched web behind the headline. It spins outwards once, on load. */
export function SuitWeb() {
  return (
    <svg className="suit-web" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {SUIT.spokes.map((d) => (
        <path key={d} d={d} pathLength={1} />
      ))}
      {SUIT.rings.map((d, i) => (
        <path key={d} d={d} pathLength={1} style={{ animationDelay: `${150 + i * 70}ms` }} />
      ))}
    </svg>
  )
}

const SUN = web(0, 0, [34, 78, 130, 190, 250], 16)

/** Rooftops from left to right, as width then height. */
const FAR = [
  90, 210, 70, 290, 110, 180, 60, 340, 100, 240, 130, 160, 80, 310, 70, 380, 120, 220, 90, 280, 100, 190, 80, 250, 170, 200,
  100, 230,
]
const NEAR = [
  120, 120, 90, 190, 70, 90, 140, 150, 60, 230, 110, 110, 150, 70, 80, 170, 130, 130, 70, 210, 160, 90, 90, 160, 170, 120,
]

function skyline(parts: number[]) {
  let x = 0
  let d = 'M0 420'
  for (let i = 0; i < parts.length; i += 2) {
    x += parts[i]!
    d += `V${420 - parts[i + 1]!}H${x}`
  }
  return `${d}V420Z`
}

/** Daybreak over the city. The sun comes up when it scrolls into view. */
export function Sunrise() {
  const ref = useRef<SVGSVGElement>(null)
  const [up, setUp] = useState(() => !('IntersectionObserver' in window))
  useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        setUp(true)
        observer.disconnect()
      },
      { threshold: 0.35 },
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return (
    <svg
      ref={ref}
      className="sunrise"
      data-up={up}
      viewBox="0 0 1440 420"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <g transform="translate(850 170)">
        <g className="sunrise-sun">
          <circle r="250" />
          {[...SUN.spokes, ...SUN.rings].map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </g>
      <path d={skyline(FAR)} className="sunrise-far" />
      <path d={skyline(NEAR)} className="sunrise-near" />
    </svg>
  )
}
