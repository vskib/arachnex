import type { FeatureCollection, Polygon } from 'geojson'
import type { Place } from '@/types/place'
import type { MemberPresence } from '@/utils/presence'
import { ownAvatarUrl } from '@/utils/avatarUrl'
import { formatRelativeTime, initials } from '@/utils/formatting'
import { circleRing } from '@/utils/geo'
import { frameShapes, toFrameId, type FrameId } from '@/components/ui/avatarFrames'

const SVG = 'http://www.w3.org/2000/svg'

/**
 * Marker DOM for MapLibre. Built with DOM APIs and textContent only, so
 * display names can never inject markup.
 */
export function createMarkerElement(onSelect: () => void): HTMLButtonElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'ax-marker'
  const frame = document.createElementNS(SVG, 'svg')
  frame.setAttribute('viewBox', '-50 -50 100 100')
  frame.setAttribute('class', 'ax-marker__frame')
  frame.setAttribute('aria-hidden', 'true')
  el.appendChild(frame)
  const face = document.createElement('span')
  face.className = 'ax-marker__face'
  el.appendChild(face)
  const tail = document.createElement('span')
  tail.className = 'ax-marker__tail'
  tail.setAttribute('aria-hidden', 'true')
  el.appendChild(tail)
  el.addEventListener('click', (e) => {
    e.stopPropagation()
    onSelect()
  })
  return el
}

function drawFrame(el: HTMLButtonElement, frame: FrameId) {
  if (el.dataset.frame === frame) return
  el.dataset.frame = frame
  const paths = frameShapes(frame).map((s) => {
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', s.d)
    path.setAttribute('fill', s.fill ?? 'none')
    path.setAttribute('stroke-linejoin', 'round')
    if (s.stroke) path.setAttribute('stroke', s.stroke)
    if (s.width) path.setAttribute('stroke-width', String(s.width))
    return path
  })
  el.querySelector('.ax-marker__frame')?.replaceChildren(...paths)
}

export function markerLabel(p: MemberPresence, now: Date): string {
  const name = p.isMe ? `${p.member.displayName} (you)` : p.member.displayName
  const who = p.sos ? `SOS active: ${name}` : name
  if (!p.location) return who
  const when = formatRelativeTime(p.location.receivedAt, now)
  return p.freshness === 'live' ? `${who}, live, updated ${when}` : `${who}, last seen ${when}`
}

export function updateMarkerElement(el: HTMLButtonElement, p: MemberPresence, selected: boolean, now: Date) {
  el.dataset.state = p.freshness
  el.dataset.me = String(p.isMe)
  el.dataset.sos = String(Boolean(p.sos))
  el.dataset.selected = String(selected)
  el.setAttribute('aria-label', markerLabel(p, now))
  el.setAttribute('aria-pressed', String(selected))
  // During an SOS nothing competes with the alert, least of all a red border.
  drawFrame(el, p.sos ? 'plain' : toFrameId(p.member.avatarFrame))
  const face = el.querySelector<HTMLElement>('.ax-marker__face')!
  const url = ownAvatarUrl(p.member.avatarUrl)
  const current = face.dataset.src ?? ''
  if (url && current !== url) {
    face.textContent = ''
    const img = document.createElement('img')
    img.src = url
    img.alt = ''
    img.referrerPolicy = 'no-referrer'
    face.appendChild(img)
    face.dataset.src = url
  } else if (!url) {
    face.textContent = initials(p.member.displayName)
    delete face.dataset.src
  }
}

/** A saved place's name. textContent only, like the markers. */
export function createPlaceLabel(name: string): HTMLElement {
  const el = document.createElement('div')
  el.className = 'ax-place'
  el.textContent = name
  return el
}

/** The circle's meet-up point. textContent only, like the markers. */
export function createMeetupPin(name: string): HTMLElement {
  const el = document.createElement('div')
  el.className = 'ax-meetup'
  const label = document.createElement('span')
  label.textContent = name
  el.appendChild(label)
  return el
}

export function placeFeatures(places: Place[]): FeatureCollection<Polygon> {
  return {
    type: 'FeatureCollection',
    features: places.map((p) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [circleRing(p.longitude, p.latitude, p.radiusM)] },
    })),
  }
}

/** GeoJSON accuracy circles for members with a location. */
export function accuracyFeatures(list: MemberPresence[]): FeatureCollection<Polygon> {
  return {
    type: 'FeatureCollection',
    features: list
      .filter((p) => p.location && (p.location.accuracyM ?? 0) > 0)
      .map((p) => ({
        type: 'Feature',
        properties: { state: p.freshness, me: p.isMe },
        geometry: {
          type: 'Polygon',
          coordinates: [
            circleRing(p.location!.longitude, p.location!.latitude, Math.min(p.location!.accuracyM ?? 0, 5000)),
          ],
        },
      })),
  }
}
