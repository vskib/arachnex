const SPOKES = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6)
const at = (r: number, a: number) => `${(300 + r * Math.cos(a)).toFixed(1)} ${(300 + r * Math.sin(a)).toFixed(1)}`

const PEOPLE = [
  { x: 300, y: 300, label: 'You', me: true },
  { x: 156, y: 175, label: 'PA' },
  { x: 458, y: 210, label: 'AN' },
  { x: 360, y: 480, label: 'BE' },
]

/** A web with your circle caught in it. Decorative: the headline says it all. */
export function HeroWeb() {
  return (
    <svg className="hero-web" viewBox="0 0 600 600" aria-hidden="true">
      <g className="hero-web-lines">
        {SPOKES.map((a) => (
          <path key={a} d={`M300 300L${at(295, a)}`} />
        ))}
        {[70, 140, 215, 295].map((r) => (
          <path key={r} d={`M${SPOKES.map((a) => at(r, a)).join('L')}Z`} />
        ))}
      </g>
      {PEOPLE.map((p) => (
        <g key={p.label} className="hero-web-pin" data-me={p.me} transform={`translate(${p.x} ${p.y})`}>
          <circle r="34" />
          <text y="7">{p.label}</text>
        </g>
      ))}
    </svg>
  )
}
