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
  { id: 'brand_new_day', label: 'Brand New Day' },
  { id: 'anti_venom', label: 'Anti-Venom' },
  { id: 'mr_negative', label: 'Mr. Negative' },
  { id: 'jackpot', label: 'Jackpot' },
  { id: 'menace', label: 'Menace' },
  { id: 'overdrive', label: 'Overdrive' },
  { id: 'screwball', label: 'Screwball' },
  { id: 'spider_tracer', label: 'Spider-Tracer' },
  { id: 'daily_bugle', label: 'Daily Bugle' },
  { id: 'freak', label: 'Freak' },
  { id: 'paper_doll', label: 'Paper Doll' },
  { id: 'inner_demon', label: 'Inner Demon' },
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
const starAt = (r: number, a: number, outer: number, inner: number, points: number) => {
  const [x, y] = at(r, a)
  return `${line(
    ...every(points).flatMap((angle) => {
      const [ox, oy] = at(outer, angle)
      const [ix, iy] = at(inner, angle + 180 / points)
      return [
        [n(x + ox), n(y + oy)] as [number, number],
        [n(x + ix), n(y + iy)] as [number, number],
      ]
    }),
  )}Z`
}
/** Filled circles `r` from the middle, each given as [degrees, size]. */
const dots = (r: number, items: Array<[number, number]>) =>
  items
    .map(([a, size]) => {
      const [x, y] = at(r, a)
      return `${ring(n(size), x, y)}Z`
    })
    .join('')
const boxAt = (r: number, a: number, size: number) => {
  const [x, y] = at(r, a)
  return `${line([x - size, y - size], [x + size, y - size], [x + size, y + size], [x - size, y + size])}Z`
}
const triangleAt = (r: number, a: number, size: number) => {
  const [x, y] = at(r, a)
  return `${line([x - size, y - size], [x + size, y], [x - size, y + size])}Z`
}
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
  brand_new_day: [
    { d: ring(41), stroke: RED, width: 14 },
    { d: ring(47.5), stroke: BLUE, width: 2.2 },
    { d: ring(34.5), stroke: BLUE, width: 1.8 },
    { d: SPOKES.map((a) => line(at(34, a), at(48, a))).join(''), stroke: INK, width: 1.25 },
    { d: sagging(40.5, 3.2, SPOKES) + sagging(47, 3.5, SPOKES), stroke: INK, width: 1.2 },
  ],
  anti_venom: [
    { d: ring(41), stroke: '#AEB6BD', width: 11 },
    {
      d: every(16)
        .map((a) => `${line(at(48, a - 5), at(36, a), at(48, a + 5))}Z`)
        .join(''),
      fill: WHITE,
      stroke: '#AEB6BD',
      width: 1,
    },
    { d: every(12).map((a) => line(at(39, a), at(46, a + 7), at(43, a + 16))).join(''), stroke: WHITE, width: 2.2 },
    { d: ring(35.5), stroke: WHITE, width: 1.5 },
  ],
  mr_negative: [
    { d: ring(41), stroke: '#080A0F', width: 13 },
    { d: ring(48), stroke: '#DDE2E5', width: 1.5 },
    { d: sagging(47, 9, every(12)), stroke: '#DDE2E5', width: 1.3 },
    { d: every(12).map((a) => line(at(37, a), at(47, a + 9))).join(''), stroke: '#89929A', width: 1.2 },
    { d: every(8, 22.5).map((a) => line(at(46, a), at(49, a + 4))).join(''), stroke: WHITE, width: 1.5 },
  ],
  jackpot: [
    { d: ring(41), stroke: '#126346', width: 13 },
    { d: ring(48), stroke: '#F6C84B', width: 2 },
    { d: ring(34.5), stroke: '#E8C65E', width: 1.8 },
    { d: every(12).map((a) => arc(41, a - 8, a + 8)).join(''), stroke: '#D93643', width: 5 },
    {
      d: dots(45, every(12).map((a): [number, number] => [a, 2.4])) +
        every(8).map((a) => starAt(45, a, 3, 1.2, 5)).join(''),
      fill: '#F8D56A',
    },
  ],
  menace: [
    { d: ring(41), stroke: '#4B455D', width: 10 },
    {
      d: every(12)
        .map((a) => `${line(at(48, a - 7), at(42, a), at(49, a + 7), at(45, a + 12))}Z`)
        .join(''),
      fill: '#858095',
      stroke: '#393344',
      width: 1.5,
    },
    { d: dots(41, every(8).map((a): [number, number] => [a, 2.4])), fill: '#E4A946' },
    { d: every(8).map((a) => triangleAt(46, a + 22.5, 2.4)).join(''), fill: '#B9A4E8' },
  ],
  overdrive: [
    { d: ring(41), stroke: '#182A33', width: 14 },
    { d: ring(41), stroke: '#27D9F5', width: 4 },
    { d: ring(47.5), stroke: '#758B93', width: 2 },
    { d: every(12).map((a) => arc(41, a - 8, a + 8)).join(''), stroke: '#8AF1FF', width: 1.4 },
    {
      d: every(8).map((a) => `${line(at(46, a - 3), at(49, a), at(46, a + 3))}Z`).join(''),
      fill: '#B8F7FF',
    },
  ],
  screwball: [
    { d: arc(38, 12, 168) + arc(38, 192, 348), stroke: '#FFE94F', width: 3.5 },
    { d: arc(44, 28, 152) + arc(44, 208, 332), stroke: '#FF4FCB', width: 3 },
    { d: arc(48, 42, 138) + arc(48, 222, 318), stroke: '#49E9F5', width: 2.5 },
    { d: every(10, 4).map((a) => arc(41, a, a + 12)).join(''), stroke: '#FF4FCB', width: 1.7 },
    {
      d: [45, 135, 225, 315].map((a) => boxAt(43, a, 3.3)).join(''),
      fill: '#11131A',
      stroke: '#49E9F5',
      width: 1.7,
    },
    { d: [45, 225].map((a) => triangleAt(43, a, 2.2)).join(''), fill: '#FFE94F' },
    { d: [135, 315].map((a) => ring(1.7, ...at(43, a))).join(''), stroke: '#FF4FCB', width: 1.4 },
  ],
  spider_tracer: [
    { d: ring(41), stroke: '#811C24', width: 14 },
    { d: ring(41), stroke: '#EE3D43', width: 8 },
    { d: ring(48), stroke: '#68181F', width: 2 },
    { d: every(16).map((a) => arc(41, a - 6, a + 6)).join(''), stroke: '#FF8583', width: 1.5 },
    {
      d: every(8).map((a) => `${line(at(47, a - 4), at(50, a), at(47, a + 4))}Z`).join(''),
      fill: '#D32D36',
      stroke: '#64191F',
      width: 1,
    },
    { d: dots(41, every(8).map((a): [number, number] => [a, 1.2])), fill: '#FFB0A8' },
  ],
  daily_bugle: [
    { d: ring(41), stroke: '#D9D3BD', width: 14 },
    { d: ring(48), stroke: '#5D594E', width: 1.5 },
    { d: ring(34), stroke: '#5D594E', width: 1.5 },
    { d: every(24).map((a) => line(at(36, a), at(47, a))).join(''), stroke: '#8A8372', width: 1 },
    {
      d: every(16)
        .map((a, i) => line(at(42, a), at(45, a + (i % 2 ? 3 : -3))))
        .join(''),
      stroke: '#39382F',
      width: 2.2,
    },
    { d: dots(44, every(8).map((a): [number, number] => [a, 1.1])), fill: '#4F4A3F' },
  ],
  freak: [
    { d: ring(41), stroke: '#746E4E', width: 12 },
    {
      d: every(16)
        .map((a) => `${line(at(49, a - 5), at(38, a), at(48, a + 6))}Z`)
        .join(''),
      fill: '#A9A16C',
      stroke: '#56533E',
      width: 1.4,
    },
    { d: every(10).map((a) => line(at(37, a), at(46, a + 11), at(41, a + 21))).join(''), stroke: '#C4B986', width: 2 },
    { d: dots(44, every(8).map((a): [number, number] => [a, 1.7])), fill: '#B7A44A' },
  ],
  paper_doll: [
    { d: star(12, 49, 39), fill: '#F1F1EF', stroke: '#929597', width: 1.2 },
    { d: star(12, 44, 36, 15), fill: '#BFC2C3', stroke: '#F8F8F6', width: 1.3 },
    { d: ring(34.5), stroke: '#F8F8F6', width: 2 },
    { d: every(12).map((a) => line(at(36, a), at(46, a + 15))).join(''), stroke: '#777D80', width: 1.2 },
  ],
  inner_demon: [
    { d: ring(41), stroke: '#17171B', width: 12 },
    { d: ring(47.5), stroke: '#D9D9DC', width: 1.5 },
    { d: 'M-17 -35C-28 -39 -37 -48 -45 -45C-48 -38 -43 -27 -34 -20M17 -35C28 -39 37 -48 45 -45C48 -38 43 -27 34 -20', stroke: WHITE, width: 3.2 },
    {
      d: every(12)
        .map((a) => `${line(at(48, a - 4), at(37, a), at(48, a + 4))}Z`)
        .join(''),
      fill: '#ECECEF',
      stroke: '#77777D',
      width: 1,
    },
    { d: 'M-16 31Q-9 44 0 46Q9 44 16 31L8 35L0 41L-8 35Z', fill: WHITE, stroke: '#77777D', width: 1 },
    { d: every(8).map((a) => line(at(42, a), at(48, a + 8))).join(''), stroke: '#A8A8AD', width: 1.3 },
  ],
}

export const frameShapes = (frame: FrameId): FrameShape[] => SHAPES[frame]
