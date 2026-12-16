/**
 * Borders people can choose for their circle. One set of shapes, drawn by
 * React (Avatar) and by plain DOM (map markers).
 *
 * Each is drawn behind the face in a 100x100 box centred on 0,0. The face,
 * and on the map its status ring, covers everything inside FACE_RADIUS.
 * Ids must match the check constraint in migration 0023.
 */
export const FACE_RADIUS = 34

export const FRAMES = [
  { id: 'plain', label: 'Plain' },
  { id: 'web', label: 'Web' },
  { id: 'suit', label: 'Red and blue' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'burst', label: 'Comic burst' },
  { id: 'sense', label: 'Sixth sense' },
  { id: 'legs', label: 'Eight legs' },
  { id: 'glitch', label: 'Glitch' },
  { id: 'dew', label: 'Morning dew' },
  { id: 'widow', label: 'Black widow' },
  { id: 'eyes', label: 'Eight eyes' },
  { id: 'cocoon', label: 'Silk cocoon' },
  { id: 'orb', label: 'Orb weaver' },
  { id: 'venom', label: 'Venom' },
  { id: 'signal', label: 'Signal' },
  { id: 'halftone', label: 'Halftone' },
] as const

export type FrameId = (typeof FRAMES)[number]['id']

/** Anything unknown (older database, newer app) is drawn as plain. */
export function toFrameId(value: unknown): FrameId {
  return FRAMES.find((f) => f.id === value)?.id ?? 'plain'
}

export interface FrameShape {
  d: string
  fill?: string
  stroke?: string
  width?: number
}

const RED = '#E0182D'
const BLUE = '#2257E6'
const INK = '#07111F'
const YELLOW = '#FFD23F'
const WHITE = '#F4F8FC'

const n = (v: number) => Number(v.toFixed(2))
/** Degrees clockwise from the top. */
function at(r: number, deg: number): [number, number] {
  const a = ((deg - 90) * Math.PI) / 180
  return [n(r * Math.cos(a)), n(r * Math.sin(a))]
}
const every = (count: number, offset = 0) => Array.from({ length: count }, (_, i) => offset + (i * 360) / count)
const line = (...points: Array<[number, number]>) => `M${points.map((p) => p.join(' ')).join('L')}`
const ring = (r: number, dx = 0, dy = 0) =>
  `M${dx - r} ${dy}A${r} ${r} 0 1 1 ${dx + r} ${dy}A${r} ${r} 0 1 1 ${dx - r} ${dy}`
const arc = (r: number, from: number, to: number) =>
  `M${at(r, from).join(' ')}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${at(r, to).join(' ')}`
const star = (points: number, outer: number, inner: number, offset = 0) =>
  `${line(...every(points, offset).flatMap((a) => [at(outer, a), at(inner, a + 180 / points)]))}Z`
/** Filled circles `r` from the middle, each given as [degrees, size]. */
const dots = (r: number, items: Array<[number, number]>) =>
  items
    .map(([a, size]) => {
      const [x, y] = at(r, a)
      return `${ring(n(size), x, y)}Z`
    })
    .join('')
/** A web thread round the circle, sagging inwards between its anchors. */
const sagging = (r: number, sag: number, angles: number[]) =>
  angles
    .map((a, i) => {
      const next = angles[i + 1] ?? angles[0]! + 360
      return `${i === 0 ? `M${at(r, a).join(' ')}` : ''}Q${at(r - sag, (a + next) / 2).join(' ')} ${at(r, next).join(' ')}`
    })
    .join('')

const SPOKES = every(14)

const SHAPES: Record<FrameId, FrameShape[]> = {
  plain: [],
  web: [
    { d: ring(41), stroke: RED, width: 14 },
    { d: SPOKES.map((a) => line(at(34, a), at(48, a))).join(''), stroke: INK, width: 1.3 },
    { d: sagging(40.5, 3.4, SPOKES) + sagging(47, 3.8, SPOKES), stroke: INK, width: 1.3 },
  ],
  suit: [
    { d: arc(41, -52, 52) + arc(41, 128, 232), stroke: RED, width: 13 },
    { d: arc(41, 55, 125) + arc(41, 235, 305), stroke: BLUE, width: 13 },
    { d: [-26, 0, 26, 154, 180, 206].map((a) => line(at(34, a), at(47.5, a))).join(''), stroke: INK, width: 1.4 },
    { d: arc(41, -52, 52) + arc(41, 128, 232), stroke: INK, width: 1.4 },
  ],
  midnight: [
    { d: ring(41), stroke: '#04060B', width: 14 },
    { d: ring(48.5), stroke: WHITE, width: 1.6 },
    {
      d: every(12)
        .map((a) => `${line(at(47.5, a - 9), at(36, a), at(47.5, a + 9))}Z`)
        .join(''),
      fill: WHITE,
    },
  ],
  burst: [
    { d: star(14, 50, 39), fill: RED },
    { d: star(14, 46, 36.5, 360 / 28), fill: YELLOW, stroke: INK, width: 1.4 },
  ],
  sense: [
    {
      d: every(12)
        .map((a) => line(at(36.5, a), at(40.5, a + 5), at(44, a - 4), at(49, a + 2)))
        .join(''),
      stroke: YELLOW,
      width: 2.8,
    },
  ],
  legs: [
    { d: ring(36), stroke: RED, width: 4.5 },
    {
      d: [
        [58, 40, 24],
        [80, 70, 58],
        [102, 110, 122],
        [126, 140, 156],
      ]
        .flatMap(([hip, knee, foot]) => [1, -1].map((s) => line(at(35, s * hip!), at(45.5, s * knee!), at(49, s * foot!))))
        .join(''),
      stroke: RED,
      width: 3.2,
    },
  ],
  glitch: [
    { d: ring(40.5, -4, -1.5), stroke: '#12D8F5', width: 5 },
    { d: ring(40.5, 4, 1.5), stroke: '#FF2E88', width: 5 },
    { d: ring(39.5), stroke: WHITE, width: 4 },
    { d: arc(44, 62, 84) + arc(44, 242, 264), stroke: YELLOW, width: 6 },
  ],
  dew: [
    { d: ring(41), stroke: '#8FA6BD', width: 2.4 },
    {
      d: dots(42, [[8, 5.6], [52, 3.6], [88, 6.4], [131, 4], [167, 5.2], [205, 3.4], [242, 6], [288, 4.2], [326, 5.4]]),
      fill: '#5FD4F4',
    },
    { d: dots(43.5, [[5, 1.8], [85, 2], [164, 1.6], [239, 1.9], [323, 1.7]]), fill: WHITE },
  ],
  widow: [
    { d: ring(41), stroke: '#05070C', width: 14 },
    { d: ring(48.6), stroke: RED, width: 2 },
    { d: `${line(at(48, 158), at(48, 202), at(41, 180))}Z${line(at(35, 157), at(35, 203), at(41, 180))}Z`, fill: RED },
  ],
  eyes: [
    { d: ring(41), stroke: '#1A1030', width: 14 },
    {
      d: dots(42, [[-48, 4], [-16, 5.6], [16, 5.6], [48, 4]]) + dots(41.5, [[140, 2.8], [166, 2.8], [194, 2.8], [220, 2.8]]),
      fill: '#FF3B4E',
    },
    { d: dots(43.5, [[-50, 1.5], [-18, 1.5], [14, 1.5], [46, 1.5]]), fill: '#FFE3E6' },
  ],
  cocoon: [
    { d: ring(41), stroke: '#E8EEF5', width: 14 },
    { d: every(18).map((a) => line(at(34.5, a), at(47.5, a + 34))).join(''), stroke: '#8196AD', width: 2 },
    { d: every(6, 10).map((a) => line(at(47.5, a), at(34.5, a + 30))).join(''), stroke: '#B9C8D8', width: 2.6 },
  ],
  orb: [
    { d: ring(41), stroke: '#F2B21B', width: 14 },
    { d: `${line(...every(28).map((a, i) => at(i % 2 ? 45 : 37.5, a)))}Z`, stroke: '#14100A', width: 3.6 },
  ],
  venom: [
    { d: ring(38.5), stroke: '#7B3FE4', width: 8 },
    { d: 'M-19 27Q-19 41 -9 49Q-8 39 -4 33ZM19 27Q19 41 9 49Q8 39 4 33Z', fill: WHITE },
    { d: dots(45.5, [[122, 3.8], [238, 3.2]]) + dots(46.5, [[109, 2.5]]), fill: '#6EF23A' },
  ],
  signal: [
    { d: arc(38, 48, 132) + arc(38, 228, 312), stroke: '#12D8F5', width: 3.4 },
    { d: arc(43, 56, 124) + arc(43, 236, 304), stroke: '#12A8E0', width: 3.2 },
    { d: arc(47.8, 65, 115) + arc(47.8, 245, 295), stroke: BLUE, width: 3 },
    { d: dots(41, [[0, 5], [180, 5]]), fill: WHITE },
  ],
  halftone: [
    { d: ring(41), stroke: BLUE, width: 14 },
    {
      d: dots(41, every(18).map((a): [number, number] => [a, 1.3 + (3.4 * (1 + Math.cos((a * Math.PI) / 90))) / 2])),
      fill: '#FF4156',
    },
  ],
}

export const frameShapes = (frame: FrameId): FrameShape[] => SHAPES[frame]
