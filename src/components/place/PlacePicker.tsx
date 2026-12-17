import { useEffect, useRef, useState } from 'react'
import { MapPinFilled } from '@/components/ui/icons'
import { applyArachnexTheme, MAP_STYLE_URL } from '@/components/map/mapStyle'
import { GeoJSONSource, Map as MapLibreMap } from '@/components/map/maplibre'
import { circleRing } from '@/utils/geo'

export interface Spot {
  latitude: number
  longitude: number
  zoom: number
}

interface PlacePickerProps {
  /** Moves the map here whenever this changes. */
  target: { latitude: number; longitude: number } | null
  radiusM: number
  onMove: (spot: Spot) => void
}

const SOURCE = 'ax-picked'
const STREET_ZOOM = 16

/** The pin stays in the middle and the map moves under it: easier with a thumb, and the arrow keys work. */
export default function PlacePicker({ target, radiusM, onMove }: PlacePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const latest = useRef({ target, radiusM, onMove })
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    latest.current = { target, radiusM, onMove }
  })

  useEffect(() => {
    if (!containerRef.current) return
    const start = latest.current.target
    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: MAP_STYLE_URL,
        center: start ? [start.longitude, start.latitude] : [121.8, 12.5],
        zoom: start ? STREET_ZOOM : 4.5,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      })
    } catch (err) {
      console.error('[places] map failed to start', err)
      queueMicrotask(() => setFailed(true))
      return
    }
    map.touchZoomRotate.disableRotation()
    mapRef.current = map
    map.on('style.load', () => {
      applyArachnexTheme(map)
      map.addSource(SOURCE, { type: 'geojson', data: area(map, latest.current.radiusM) })
      map.addLayer({ id: 'ax-picked-fill', type: 'fill', source: SOURCE, paint: { 'fill-color': '#FF8F9A', 'fill-opacity': 0.15 } })
      map.addLayer({ id: 'ax-picked-line', type: 'line', source: SOURCE, paint: { 'line-color': '#FF8F9A', 'line-width': 1.5 } })
    })
    const report = () => {
      drawArea(map, latest.current.radiusM)
      const c = map.getCenter().wrap()
      latest.current.onMove({ latitude: c.lat, longitude: c.lng, zoom: map.getZoom() })
    }
    map.on('click', (e) => map.easeTo({ center: e.lngLat }))
    map.on('move', report)
    map.on('load', report)
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    if (target) mapRef.current?.jumpTo({ center: [target.longitude, target.latitude], zoom: STREET_ZOOM })
  }, [target])

  useEffect(() => {
    if (mapRef.current) drawArea(mapRef.current, radiusM)
  }, [radiusM])

  if (failed) return <p className="p-4 text-sm text-silver">This device can’t display the map.</p>
  return (
    <div className="relative size-full">
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} role="region" aria-label="Map. Tap the place, or move the map until the pin is on it." />
      <MapPinFilled
        className="pointer-events-none absolute top-1/2 left-1/2 size-8 -translate-x-1/2 -translate-y-full text-cyan"
        aria-hidden="true"
      />
    </div>
  )
}

function area(map: MapLibreMap, radiusM: number) {
  const c = map.getCenter()
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [circleRing(c.lng, c.lat, radiusM)] },
  }
}

function drawArea(map: MapLibreMap, radiusM: number) {
  const source = map.getSource(SOURCE)
  if (source instanceof GeoJSONSource) source.setData(area(map, radiusM))
}
