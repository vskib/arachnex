/** The tutorial's animations: each takes seconds into the loop and returns SVG markup for a 292×228 viewBox. */

const RED = '#E0263C'
const GREEN = '#34D399'
const PINK = 'rgb(255,143,154)'

const clamp = (x: number) => Math.max(0, Math.min(1, x))
/** 0 before `a`, 1 after `b`. */
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)
const back = (x: number) => (x <= 0 ? 0 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2)
const lerp = (a: number, b: number, p: number) => a + (b - a) * p

const person = (x: number, y: number, initials: string, ring = GREEN, scale = 1) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><circle r="19" fill="#2a1519" stroke="${ring}" stroke-width="2.5"/><text y="4.5" text-anchor="middle" font-size="12" font-weight="600" fill="#fff">${initials}</text></g>`

const bell = 'M0-6c-3.5 0-4 2.5-4 5.5l-1.5 3.5h11L4-.5C4-3.5 3.5-6 0-6zM-2 4.5a2 2 0 004 0z'

const streets = `<g stroke="${PINK}" stroke-opacity=".1" stroke-width="9" fill="none"><path d="M-10 185H310M-10 95H310M70-10V240M220-10V240"/></g>`

function places(t: number) {
  const p = ease(span(t, 0.5, 2.9))
  const x = lerp(35, 205, p)
  const y = lerp(195, 125, ease(span(t, 1.2, 2.9)))
  const inside = span(t, 2.5, 2.9)
  const wave = span(t, 2.8, 4)
  const color = inside ? GREEN : PINK
  const note = span(t, 3, 3.6)
  return (
    streets +
    `<circle cx="205" cy="125" r="58" fill="${color}" fill-opacity="${0.08 + inside * 0.08}" stroke="${color}" stroke-dasharray="4 5"/>` +
    (wave > 0 && wave < 1
      ? `<circle cx="205" cy="125" r="${58 + wave * 55}" fill="none" stroke="${GREEN}" stroke-opacity="${1 - wave}" stroke-width="2"/>`
      : '') +
    `<path d="M35 195Q120 195 205 125" fill="none" stroke="${GREEN}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round" opacity="${p * (1 - inside)}"/>` +
    `<g transform="translate(205 ${lerp(125, 82, inside)})" fill="#fff"><path d="M0-16L18 0H12V16H-12V0H-18Z"/></g>` +
    `<text x="205" y="202" text-anchor="middle" font-size="11" fill="#ded6d7">Home</text>` +
    person(x, y, 'BE') +
    (note > 0
      ? `<g transform="translate(20 ${lerp(-64, 12, back(note))})"><rect width="252" height="52" rx="16" fill="#1f1114" stroke="${PINK}" stroke-opacity=".6"/><circle cx="28" cy="26" r="15" fill="${RED}"/><path transform="translate(28 27) scale(1.6)" d="${bell}" fill="#fff"/><text x="54" y="23" font-size="12" font-weight="600" fill="#fff">Ben arrived at Home</text><text x="54" y="39" font-size="11" fill="#ded6d7">Just now</text></g>`
      : '')
  )
}

function meetup(t: number) {
  const people = [
    { from: [38, 190], to: [112, 148], initials: 'PA', at: 1.5 },
    { from: [262, 200], to: [188, 152], initials: 'AN', at: 2 },
    { from: [45, 52], to: [150, 42], initials: 'BE', at: 2.5 },
  ] as const
  let s = streets
  for (const { from, to, initials, at } of people) {
    const p = ease(span(t, at, at + 2.2))
    const x = lerp(from[0], to[0], p)
    const y = lerp(from[1], to[1], p)
    s += `<line x1="${x}" y1="${y}" x2="150" y2="118" stroke="${RED}" stroke-opacity="${span(t, at - 0.3, at) * (1 - p)}" stroke-dasharray="3 5"/>`
    s += person(x, y, initials, p >= 1 ? GREEN : '#ded6d7')
    const check = back(span(t, at + 2.2, at + 2.6))
    if (check > 0)
      s += `<g transform="translate(${x + 15} ${y - 15}) scale(${check})"><circle r="10" fill="${GREEN}"/><path d="M-4 0l3 3 6-6" fill="none" stroke="#04140d" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`
  }
  const wave = span(t, 0.9, 1.9)
  if (wave > 0 && wave < 1)
    s += `<ellipse cx="150" cy="128" rx="${10 + wave * 60}" ry="${4 + wave * 24}" fill="none" stroke="${RED}" stroke-opacity="${1 - wave}" stroke-width="2"/>`
  s += `<g transform="translate(150 ${lerp(-60, 128, back(span(t, 0.3, 0.95)))})"><path d="M0 0C-6-14-21-22-21-37a21 21 0 0142 0C21-22 6-14 0 0z" fill="${RED}"/><circle cy="-37" r="8" fill="#fff"/></g>`
  s += `<g opacity="${span(t, 1, 1.4)}"><rect x="99" y="192" width="102" height="28" rx="14" fill="#1f1114" stroke="${PINK}" stroke-opacity=".6"/><text x="150" y="210" text-anchor="middle" font-size="11.5" fill="#fff">SM Naga</text></g>`
  return s
}

function checkin(t: number) {
  const press = span(t, 0.9, 1.05) * (1 - span(t, 1.15, 1.4))
  const sent = t > 1.1
  const fly = ease(span(t, 1.3, 2.5))
  const circle = [
    { x: 62, y: 62, initials: 'PA' },
    { x: 150, y: 42, initials: 'AN' },
    { x: 238, y: 62, initials: 'BE' },
  ]
  let s = `<g stroke="${PINK}" stroke-opacity=".14" fill="none">${[50, 95, 140, 185].map((r) => `<circle cx="150" cy="185" r="${r}"/>`).join('')}</g>`
  circle.forEach(({ x, y, initials }, i) => {
    s += `<path d="M150 180L${x} ${y}" stroke="${RED}" stroke-opacity="${0.45 * fly}" pathLength="1" stroke-dasharray="${fly} 1"/>`
    if (fly > 0 && fly < 1) s += `<circle cx="${lerp(150, x, fly)}" cy="${lerp(180, y, fly)}" r="6" fill="${RED}"/>`
    s += person(x, y, initials, t > 2.45 ? GREEN : '#ded6d7', 1 + 0.25 * Math.sin(Math.PI * span(t, 2.45, 2.95)))
    const badge = back(span(t, 3.1 + i * 0.35, 3.5 + i * 0.35))
    if (badge > 0)
      s += `<g transform="translate(${x + 17} ${y + 20}) scale(${badge})"><circle r="10" fill="${RED}" stroke="#0b0608" stroke-width="1.5"/><path d="${bell}" fill="#fff"/></g>`
  })
  s += `<g transform="translate(150 190) scale(${1 - press * 0.07})"><rect x="-86" y="-22" width="172" height="44" rx="22" fill="${sent ? GREEN : RED}"/><text y="5" text-anchor="middle" font-size="14" font-weight="600" fill="${sent ? '#04140d' : '#fff'}">${sent ? 'Sent' : 'Home safe'}</text></g>`
  const move = ease(span(t, 0.2, 0.9))
  const finger = span(t, 0.1, 0.35) * (1 - span(t, 1.5, 1.9))
  s += `<circle cx="${lerp(250, 190, move)}" cy="${lerp(222, 198, move)}" r="${17 - press * 5}" fill="#fff" fill-opacity="${0.35 * finger}" stroke="#fff" stroke-opacity="${finger}"/>`
  return s
}

export const TOUR_SCENES = { places, meetup, checkin }
export type TourArt = keyof typeof TOUR_SCENES

/** Seconds before the animation starts over. */
export const LOOP_S = 6.8
/** A moment where each scene has finished happening, for people who turned motion off. */
export const STILL_S = 5.6
