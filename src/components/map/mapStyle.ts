import type { Map as MapLibreMap } from 'maplibre-gl'

/** OpenFreeMap's dark vector style: free, no API key. Override with VITE_MAP_STYLE_URL. */
export const DEFAULT_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark'

export const MAP_STYLE_URL: string = import.meta.env.VITE_MAP_STYLE_URL?.trim() || DEFAULT_STYLE_URL

type PaintName = Parameters<MapLibreMap['setPaintProperty']>[1]

const C = {
  abyss: '#0A0A0D',
  deep: '#171114',
  panel: '#1F181B',
  road: '#B5757D',
  silver: '#B5AAAC',
  roadMinor: '#2C2226',
  green: '#100D0F',
}

const MAJOR_ROAD = /motorway|trunk|primary|highway-major/
const ROAD = /road|highway|street|path|track|bridge|tunnel|transportation|aeroway/

/**
 * Recolours whichever base style is loaded into the ARACHNEX palette:
 * near-black land and water, rose-tinted major roads ("threads"), quiet
 * silver labels. Matches by layer type and id so it degrades gracefully
 * on other styles; a layer without a property is simply skipped.
 */
export function applyArachnexTheme(map: MapLibreMap) {
  const layers = map.getStyle().layers ?? []
  for (const layer of layers) {
    const id = layer.id
    const paint = (prop: PaintName, value: unknown) => {
      try {
        map.setPaintProperty(id, prop, value as never)
      } catch {
        // property not valid for this layer in this style
      }
    }
    switch (layer.type) {
      case 'background':
        paint('background-color', C.abyss)
        break
      case 'fill':
        if (/water|ocean|lake|river/.test(id)) paint('fill-color', C.deep)
        else if (/building/.test(id)) {
          paint('fill-color', C.panel)
          paint('fill-opacity', 0.5)
        } else if (/park|wood|grass|forest|landcover|landuse|glacier|ice/.test(id)) {
          paint('fill-color', C.green)
          paint('fill-opacity', 0.6)
        }
        break
      case 'line':
        if (/water/.test(id)) paint('line-color', C.deep)
        else if (/boundary|admin/.test(id)) {
          paint('line-color', C.silver)
          paint('line-opacity', 0.25)
        } else if (MAJOR_ROAD.test(id)) {
          paint('line-color', C.road)
          paint('line-opacity', 0.38)
        } else if (ROAD.test(id)) {
          paint('line-color', C.roadMinor)
        }
        break
      case 'symbol':
        paint('text-color', C.silver)
        paint('text-halo-color', C.abyss)
        paint('text-halo-width', 1.2)
        break
      case 'raster':
        paint('raster-opacity', 0.12)
        paint('raster-saturation', -1)
        break
      default:
        break
    }
  }
  addPlaceNames(map)
}

/** The dark style names streets and districts only. This adds malls, schools, churches and the like. */
function addPlaceNames(map: MapLibreMap) {
  if (!map.getSource('openmaptiles') || map.getLayer('ax-poi')) return
  map.addLayer({
    id: 'ax-poi',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'poi',
    minzoom: 13,
    // Best known first, and more of them the closer you zoom.
    filter: ['all', ['has', 'name'], ['<=', ['get', 'rank'], ['step', ['zoom'], 6, 15, 20, 16, 60]]],
    layout: {
      'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']],
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-max-width': 8,
      'text-padding': 6,
      'symbol-sort-key': ['get', 'rank'],
    },
    paint: { 'text-color': C.silver, 'text-halo-color': C.abyss, 'text-halo-width': 1.4 },
  })
}
