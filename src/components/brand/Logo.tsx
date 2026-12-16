import { useId } from 'react'
import {
  BRAND_COLORS,
  FULL_LOGO,
  SMALL_LOGO,
  nodePositions,
  ringPath,
  spokePath,
  sweepPath,
} from './logoGeometry'

interface LogoMarkProps {
  size?: number
  /** Animate the radar sweep (loading screen only). */
  scanning?: boolean
  className?: string
}

/** The ARACHNEX web mark. Uses the simplified geometry below 28px. */
export function LogoMark({ size = 32, scanning = false, className }: LogoMarkProps) {
  const gid = useId()
  const opts = size < 28 ? SMALL_LOGO : FULL_LOGO
  const c = 32
  const outer = 30
  const nodes = nodePositions(c, c, outer, opts.rings)

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {opts.sweep && (
        <>
          <defs>
            <radialGradient id={gid} cx={c} cy={c} r={outer} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={BRAND_COLORS.sweep} stopOpacity="0.05" />
              <stop offset="1" stopColor={BRAND_COLORS.sweep} stopOpacity="0.45" />
            </radialGradient>
          </defs>
          <path
            d={sweepPath(c, c, outer)}
            fill={`url(#${gid})`}
            style={scanning ? { transformOrigin: '32px 32px', animation: 'ax-sweep 2.4s linear infinite' } : undefined}
          />
        </>
      )}
      <g
        fill="none"
        stroke={BRAND_COLORS.line}
        strokeWidth={opts.strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={spokePath(c, c, outer)} strokeOpacity={0.55} />
        {opts.rings.map((f) => (
          <path key={f} d={ringPath(c, c, outer * f, opts.sag)} />
        ))}
      </g>
      <g fill={BRAND_COLORS.node}>
        {nodes.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={opts.nodeRadius} />
        ))}
      </g>
      <circle cx={c} cy={c} r={opts.nodeRadius * 1.25} fill="var(--color-abyss)" stroke={BRAND_COLORS.core} strokeWidth={opts.strokeWidth} />
    </svg>
  )
}

/** Mark plus wordmark, for the sidebar and auth screens. */
export function Logo({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className="wordmark" style={{ fontSize: size * 0.56 }}>
        ARACHNEX
      </span>
    </span>
  )
}
