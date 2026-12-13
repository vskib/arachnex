/**
 * Large radial web grid used behind the sign-in screens: the same
 * polygonal ring geometry as the logo, drawn as faint hairlines so the
 * auth screens feel like the edge of the network.
 */
import { ringPath, spokePath } from './logoGeometry'

export function WebBackdrop({ className = '', core = true }: { className?: string; core?: boolean }) {
  const c = 500
  const rings = [90, 170, 250, 330, 410, 490]
  return (
    <svg
      viewBox="0 0 1000 1000"
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      <g fill="none" stroke="#19C8E5" strokeWidth="1" vectorEffect="non-scaling-stroke">
        <path d={spokePath(c, c, 490)} strokeOpacity="0.08" />
        {rings.map((r, i) => (
          <path key={r} d={ringPath(c, c, r, 0.08)} strokeOpacity={0.14 - i * 0.018} />
        ))}
      </g>
      {core && <circle cx={c} cy={c} r="4" fill="#19C8E5" fillOpacity="0.6" />}
    </svg>
  )
}
