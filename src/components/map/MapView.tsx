import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useAccessibilityStore } from '@/stores/accessibilityStore'
import { LoaderCircle, MapPinned } from 'lucide-react'
import type { Place } from '@/types/place'
import type { MemberPresence } from '@/utils/presence'
import { GeoJSONSource, LngLatBounds, Map as MapLibreMap, Marker } from './maplibre'
import { accuracyFeatures, createMarkerElement, createMeetupPin, createPlaceLabel, placeFeatures, updateMarkerElement } from './markers'
import { applyArachnexTheme, MAP_STYLE_URL } from './mapStyle'

export interface MapViewHandle {
  zoomIn: () => void
  zoomOut: () => void
  flyTo: (lng: number, lat: number, zoom?: number) => void
  fitAll: () => void
}

interface MapViewProps {
  presences: MemberPresence[]
  places: Place[]
  /** Where the circle is meeting up, if anywhere. */
  meetup?: { name: string; latitude: number; longitude: number } | null
  selectedUserId: string | null
  onSelect: (userId: string | null) => void
  now: Date
  /**
   * Frames the selected member, or everyone, once each time this changes.
   * Null until the circle's locations are known.
   */
  frameKey: string | null
  /** Extra padding so fitAll keeps markers clear of overlays (e.g. bottom sheet). */
  fitPadding?: { top: number; right: number; bottom: number; left: number }
}

const ACCURACY_SOURCE = 'ax-accuracy'
const PLACE_SOURCE = 'ax-places'

type MapPhase = 'loading' | 'ready' | 'error'

export const MapView = forwardRef<MapViewHandle, MapViewProps>(function MapView(
  { presences, places, meetup, selectedUserId, onSelect, now, frameKey, fitPadding = { top: 80, right: 80, bottom: 80, left: 80 } },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef(new Map<string, { marker: Marker; el: HTMLButtonElement }>())
  const framedKey = useRef<string | null>(null)
  const onSelectRef = useRef(onSelect)
  const [phase, setPhase] = useState<MapPhase>('loading')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current) return
    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: MAP_STYLE_URL,
        center: [0, 20],
        zoom: 1.4,
        // The style's sources declare their own attribution, which MapLibre shows.
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      })
    } catch (err) {
      // Typically: WebGL unavailable or disabled.
      console.error('[map] failed to start', err)
      queueMicrotask(() => {
        setPhase('error')
        setError('This device or browser can’t display the map (WebGL is unavailable).')
      })
      return
    }
    map.touchZoomRotate.disableRotation()
    mapRef.current = map

    map.on('style.load', () => {
      applyArachnexTheme(map)
      if (!map.getSource(PLACE_SOURCE)) {
        map.addSource(PLACE_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        map.addLayer({
          id: 'ax-places-fill',
          type: 'fill',
          source: PLACE_SOURCE,
          paint: { 'fill-color': '#F8F5F5', 'fill-opacity': 0.06 },
        })
        map.addLayer({
          id: 'ax-places-line',
          type: 'line',
          source: PLACE_SOURCE,
          paint: { 'line-color': '#F8F5F5', 'line-opacity': 0.4, 'line-width': 1 },
        })
      }
      if (!map.getSource(ACCURACY_SOURCE)) {
        map.addSource(ACCURACY_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        map.addLayer({
          id: 'ax-accuracy-fill',
          type: 'fill',
          source: ACCURACY_SOURCE,
          paint: {
            'fill-color': ['case', ['get', 'me'], '#F3EEEE', ['==', ['get', 'state'], 'live'], '#34D399', '#B5AAAC'],
            'fill-opacity': 0.1,
          },
        })
        map.addLayer({
          id: 'ax-accuracy-line',
          type: 'line',
          source: ACCURACY_SOURCE,
          paint: {
            'line-color': ['case', ['get', 'me'], '#F3EEEE', ['==', ['get', 'state'], 'live'], '#34D399', '#B5AAAC'],
            'line-opacity': 0.35,
            'line-width': 1,
            'line-dasharray': ['case', ['==', ['get', 'state'], 'stale'], ['literal', [2, 2]], ['literal', [1, 0]]],
          },
        })
      }
    })
    map.on('load', () => setPhase('ready'))
    map.on('error', (e) => {
      // Before first load, an error means the style itself failed.
      if (!map.loaded() && !map.isStyleLoaded()) {
        console.error('[map] style failed to load', e.error)
        setPhase('error')
        setError('The map couldn’t load. Check your connection; member details are still listed.')
      }
    })
    map.on('click', () => onSelectRef.current(null))

    const markers = markersRef.current
    return () => {
      markers.forEach(({ marker }) => marker.remove())
      markers.clear()
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Sync markers and accuracy circles with presences.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = markersRef.current
    const withLocation = presences.filter((p) => p.location)
    const keep = new Set(withLocation.map((p) => p.member.userId))

    for (const [id, { marker }] of markers) {
      if (!keep.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    }
    for (const p of withLocation) {
      const id = p.member.userId
      let entry = markers.get(id)
      if (!entry) {
        const el = createMarkerElement(() => onSelectRef.current(id))
        const marker = new Marker({ element: el, anchor: 'bottom' })
          .setLngLat([p.location!.longitude, p.location!.latitude])
          .addTo(map)
        entry = { marker, el }
        markers.set(id, entry)
      } else {
        entry.marker.setLngLat([p.location!.longitude, p.location!.latitude])
      }
      updateMarkerElement(entry.el, p, id === selectedUserId, now)
      // Selected and own markers render above the others.
      entry.el.style.zIndex = id === selectedUserId ? '3' : p.isMe ? '2' : '1'
    }

    const source = map.getSource(ACCURACY_SOURCE)
    if (source instanceof GeoJSONSource) source.setData(accuracyFeatures(withLocation))

    if (frameKey !== null && framedKey.current !== frameKey && withLocation.length > 0 && phase === 'ready') {
      framedKey.current = frameKey
      const focused = withLocation.filter((p) => p.member.userId === selectedUserId)
      fit(map, focused.length > 0 ? focused : withLocation, fitPadding, false)
    }
  }, [presences, selectedUserId, now, phase, fitPadding, frameKey])

  // Saved places: an outline of each, with its name.
  useEffect(() => {
    const map = mapRef.current
    if (!map || phase !== 'ready') return
    const source = map.getSource(PLACE_SOURCE)
    if (source instanceof GeoJSONSource) source.setData(placeFeatures(places))
    const labels = places.map((p) =>
      new Marker({ element: createPlaceLabel(p.name), anchor: 'top', offset: [0, 6] })
        .setLngLat([p.longitude, p.latitude])
        .addTo(map),
    )
    return () => labels.forEach((l) => l.remove())
  }, [places, phase])

  const meetupName = meetup?.name
  const meetupLat = meetup?.latitude
  const meetupLng = meetup?.longitude
  useEffect(() => {
    const map = mapRef.current
    if (!map || phase !== 'ready' || meetupName === undefined || meetupLat === undefined || meetupLng === undefined) return
    const pin = new Marker({ element: createMeetupPin(meetupName), anchor: 'bottom' }).setLngLat([meetupLng, meetupLat]).addTo(map)
    return () => void pin.remove()
  }, [meetupName, meetupLat, meetupLng, phase])

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => mapRef.current?.zoomIn(),
      zoomOut: () => mapRef.current?.zoomOut(),
      flyTo: (lng, lat, zoom) =>
        mapRef.current?.flyTo({ center: [lng, lat], zoom: Math.max(zoom ?? 15, mapRef.current.getZoom()), essential: true, animate: !useAccessibilityStore.getState().reduceMotion }),
      fitAll: () => {
        const map = mapRef.current
        const withLocation = presences.filter((p) => p.location)
        if (map && withLocation.length > 0) fit(map, withLocation, fitPadding, true)
      },
    }),
    [presences, fitPadding],
  )

  // isolate: markers have z-indexes and must stay below the controls over the map.
  return (
    <div className="relative isolate size-full bg-abyss">
      {/* Inline position: MapLibre's unlayered CSS (.maplibregl-map { position: relative })
          would otherwise override Tailwind's layered utilities and collapse the height. */}
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} aria-label="Map of circle members" role="region" />
      {phase === 'loading' && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status">
          <span className="inline-flex items-center gap-2 text-sm text-silver">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            Loading map…
          </span>
        </div>
      )}
      {phase === 'error' && (
        <div className="absolute inset-0 grid place-items-center p-6" role="alert">
          <div className="max-w-xs text-center">
            <MapPinned className="mx-auto size-6 text-silver" aria-hidden="true" />
            <p className="mt-3 text-sm text-silver">{error}</p>
          </div>
        </div>
      )}
    </div>
  )
})

function fit(
  map: MapLibreMap,
  list: MemberPresence[],
  padding: { top: number; right: number; bottom: number; left: number },
  animate: boolean,
) {
  if (list.length === 1) {
    const l = list[0]!.location!
    map.jumpTo({ center: [l.longitude, l.latitude], zoom: 15 })
    return
  }
  const bounds = new LngLatBounds()
  list.forEach((p) => bounds.extend([p.location!.longitude, p.location!.latitude]))
  // On a small map the usual margins would leave no room, and MapLibre would
  // give up. Keep at least 40% of each side for the people.
  const { clientWidth: w, clientHeight: h } = map.getContainer()
  const kx = Math.min(1, (0.6 * w) / (padding.left + padding.right))
  const ky = Math.min(1, (0.6 * h) / (padding.top + padding.bottom))
  map.fitBounds(bounds, {
    padding: { left: padding.left * kx, right: padding.right * kx, top: padding.top * ky, bottom: padding.bottom * ky },
    maxZoom: 16,
    animate: animate && !useAccessibilityStore.getState().reduceMotion,
  })
}
