/**
 * Geometry for the ARACHNEX mark: an original, polygonal web.
 *
 * Eight spokes radiate from the centre. Rings connect neighbouring spokes
 * with segments that sag slightly toward the centre (as real orb-web
 * threads do under tension), which gives the mark its character at large
 * sizes while still reading as a clean octagon at favicon size.
 * A radar sweep wedge and three "member" nodes mark it as a tracking network.
 *
 * Pure functions only: shared by the React <Logo> and the icon build script.
 */

export interface LogoOptions {
  /** Ring radii as fractions of the outer radius (outermost last). */
  rings: number[]
  /** How far each ring segment sags inward, as a fraction of ring radius. */
  sag: number
  strokeWidth: number
  nodeRadius: number
  /** Draw the radar sweep wedge. */
  sweep: boolean
}

export const FULL_LOGO: LogoOptions = {
  rings: [0.34, 0.66, 1],
  sag: 0.1,
  strokeWidth: 1.25,
  nodeRadius: 2.4,
  sweep: true,
}

/** Simplified variant for 16–32px favicons: fewer, heavier lines. */
export const SMALL_LOGO: LogoOptions = {
  rings: [0.5, 1],
  sag: 0.06,
  strokeWidth: 3.2,
  nodeRadius: 4.2,
  sweep: false,
}

const SPOKES = 8
// Rotate so a flat edge sits at the top, which reads as more "engineered".
const ANGLE_OFFSET = -Math.PI / 2 + Math.PI / SPOKES

const r2 = (n: number) => Math.round(n * 100) / 100

/** Point on spoke `i` (0-7, clockwise from upper right) at `radius`. */
export function polar(cx: number, cy: number, radius: number, i: number) {
  const a = ANGLE_OFFSET + (i * 2 * Math.PI) / SPOKES
  return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) }
}

export function spokePath(cx: number, cy: number, outer: number): string {
  let d = ''
  for (let i = 0; i < SPOKES; i++) {
    const p = polar(cx, cy, outer, i)
    d += `M${r2(cx)} ${r2(cy)}L${r2(p.x)} ${r2(p.y)}`
  }
  return d
}

export function ringPath(cx: number, cy: number, radius: number, sag: number): string {
  let d = ''
  for (let i = 0; i < SPOKES; i++) {
    const a = polar(cx, cy, radius, i)
    const b = polar(cx, cy, radius, i + 1)
    // Control point: segment midpoint pulled toward the centre.
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    const qx = mx + (cx - mx) * sag
    const qy = my + (cy - my) * sag
    d += `${i === 0 ? 'M' : 'L'}${r2(a.x)} ${r2(a.y)}Q${r2(qx)} ${r2(qy)} ${r2(b.x)} ${r2(b.y)}`
  }
  return d + 'Z'
}

/** Wedge between spoke 0 and spoke 1 out to the outer ring. */
export function sweepPath(cx: number, cy: number, outer: number): string {
  const a = polar(cx, cy, outer, 0)
  const b = polar(cx, cy, outer, 1)
  return `M${r2(cx)} ${r2(cy)}L${r2(a.x)} ${r2(a.y)}L${r2(b.x)} ${r2(b.y)}Z`
}

/** Member nodes: fixed positions on the web (ring index, spoke index). */
export function nodePositions(cx: number, cy: number, outer: number, rings: number[]) {
  const picks: Array<[number, number]> = [
    [rings.length - 1, 1],
    [Math.max(0, rings.length - 2), 4],
    [rings.length - 1, 6],
  ]
  return picks.map(([ring, spoke]) => polar(cx, cy, outer * (rings[ring] ?? 1), spoke))
}

export interface LogoColors {
  line: string
  node: string
  core: string
  sweep: string
}

export const BRAND_COLORS: LogoColors = {
  line: '#E0263C',
  node: '#F8F5F5',
  core: '#E0263C',
  sweep: '#E0263C',
}

/**
 * Standalone SVG markup (used for favicon/icon generation).
 * `size` is the viewBox; `padding` is the fraction left empty on each side.
 */
export function logoSvg(opts: {
  size: number
  padding: number
  options: LogoOptions
  colors?: LogoColors
  background?: string
}): string {
  const { size, padding, options, colors = BRAND_COLORS, background } = opts
  const c = size / 2
  const outer = size / 2 - size * padding
  const scale = size / 64
  const sw = r2(options.strokeWidth * scale)
  const nr = r2(options.nodeRadius * scale)
  const gid = 'axsweep'

  const rings = options.rings
    .map((f) => `<path d="${ringPath(c, c, outer * f, options.sag)}"/>`)
    .join('')
  const nodes = nodePositions(c, c, outer, options.rings)
    .map((p) => `<circle cx="${r2(p.x)}" cy="${r2(p.y)}" r="${nr}"/>`)
    .join('')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
    background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : '',
    options.sweep
      ? `<defs><radialGradient id="${gid}" cx="${c}" cy="${c}" r="${outer}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${colors.sweep}" stop-opacity="0.05"/><stop offset="1" stop-color="${colors.sweep}" stop-opacity="0.45"/></radialGradient></defs><path d="${sweepPath(c, c, outer)}" fill="url(#${gid})"/>`
      : '',
    `<g fill="none" stroke="${colors.line}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">`,
    `<path d="${spokePath(c, c, outer)}" stroke-opacity="0.55"/>`,
    rings,
    '</g>',
    `<g fill="${colors.node}">${nodes}</g>`,
    `<circle cx="${c}" cy="${c}" r="${r2(nr * 1.25)}" fill="${colors.core}"/>`,
    '</svg>',
  ].join('')
}
