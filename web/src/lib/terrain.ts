// Relief shading, contour lines and peaks, added on top of the grey base style.
import mlcontour from 'maplibre-contour';
import { addProtocol, type Map } from 'maplibre-gl';

// Zoom 12 is covered worldwide; deeper zooms only exist in some regions.
const MAXZOOM = 12;

const dem = new mlcontour.DemSource({
  url: 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp',
  encoding: 'terrarium',
  maxzoom: MAXZOOM,
  worker: true,
});
dem.setupMaplibre({ addProtocol });

const FONT = ['Noto Sans Regular'];
const HALO = { 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 };

/** Call once the style has loaded, before adding layers that belong on top. */
export function addTerrain(map: Map) {
  map.addSource('dem', {
    type: 'raster-dem',
    tiles: [dem.sharedDemProtocolUrl],
    encoding: 'terrarium',
    tileSize: 512,
    maxzoom: MAXZOOM,
    attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
  });
  map.addSource('contours', {
    type: 'vector',
    tiles: [dem.contourProtocolUrl({
      // Zoom: [minor line, major line] spacing in metres.
      thresholds: { 11: [200, 1000], 12: [100, 500], 14: [50, 200], 15: [20, 100] },
      overzoom: 1,
    })],
    maxzoom: 15,
  });

  map.setPaintProperty('landcover_glacier', 'fill-color', '#d5e9f5');

  // Under water, buildings and roads.
  map.addLayer({
    id: 'hillshade', type: 'hillshade', source: 'dem',
    paint: {
      'hillshade-exaggeration': 0.4,
      'hillshade-shadow-color': '#4a5560',
    },
  }, 'waterway');
  map.addLayer({
    id: 'contours', type: 'line', source: 'contours', 'source-layer': 'contours',
    paint: {
      'line-color': '#8a7560',
      'line-opacity': 0.35,
      'line-width': ['match', ['get', 'level'], 1, 1, 0.5],
    },
  }, 'waterway');
  map.addLayer({
    id: 'contour-labels', type: 'symbol', source: 'contours', 'source-layer': 'contours',
    filter: ['>', ['get', 'level'], 0],
    layout: {
      'symbol-placement': 'line',
      'text-field': ['concat', ['to-string', ['get', 'ele']], ' m'],
      'text-font': FONT,
      'text-size': 10,
    },
    paint: { 'text-color': '#6f5f4f', ...HALO },
  });
  map.addLayer({
    id: 'peaks', type: 'symbol', source: 'openmaptiles', 'source-layer': 'mountain_peak',
    filter: ['has', 'name'],
    minzoom: 11,
    layout: {
      'text-field': [
        'case',
        ['has', 'ele'],
        ['concat', ['get', 'name'], '\n▲ ', ['to-string', ['get', 'ele']], ' m'],
        ['get', 'name'],
      ],
      'text-font': FONT,
      'text-size': 11,
    },
    paint: { 'text-color': '#5c4a3a', ...HALO },
  });
}
