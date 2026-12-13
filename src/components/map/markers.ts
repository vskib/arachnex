import type { FeatureCollection, Polygon } from 'geojson'
import type { MemberPresence } from '@/utils/presence'
import { formatRelativeTime, initials } from '@/utils/formatting'
import { circleRing } from '@/utils/geo'

/**
 * Marker DOM for MapLibre. Built with DOM APIs and textContent only, so
 * display names can never inject markup.
 */
export function createMarkerElement(onSelect: () => void): HTMLButtonElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className = 'ax-marker'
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
  const face = el.firstElementChild as HTMLElement
  const url = p.member.avatarUrl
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
