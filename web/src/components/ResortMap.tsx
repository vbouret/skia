import type { Feature } from 'geojson';
import { LngLatBounds, Popup, type Map } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { fetchArea, type Area } from '../lib/area';
import { DIFFICULTIES, RUN_COLORS } from '../lib/difficulty';
import { useUnits } from '../lib/hooks';
import { liftLabel } from '../lib/lifts';
import { clickable, createMap, popupContent } from '../lib/map';
import { addTerrain } from '../lib/terrain';
import { format, type Units } from '../lib/units';

const colour = (name: string | null) => RUN_COLORS[name ?? 'grey'] ?? RUN_COLORS.grey!;
const grade = (difficulty: string | null) =>
  difficulty ? (DIFFICULTIES[difficulty] ?? difficulty) : 'Unknown';

function draw(map: Map, area: Area, units: () => Units) {
  const collection = (features: Feature[]) => ({
    type: 'geojson' as const,
    data: { type: 'FeatureCollection' as const, features },
  });
  map.addSource('surfaces', collection(area.run_areas.flatMap((run) =>
    run.rings.map((ring): Feature => ({
      type: 'Feature',
      geometry: { type: 'Polygon', coordinates: [ring] },
      properties: { color: colour(run.color) },
    })))));
  map.addSource('runs', collection(area.runs.map((run, i): Feature => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: run.line },
    properties: {
      i,
      color: colour(run.color),
      label: run.name ?? run.ref ?? '',
      sort: -run.km,
    },
  }))));
  map.addSource('lifts', collection(area.lift_lines.map((lift, i): Feature => ({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: lift.line },
    properties: {
      i,
      label: lift.name ?? '',
      sort: -(lift.length_m ?? 0),
    },
  }))));
  map.addLayer({
    id: 'surfaces', type: 'fill', source: 'surfaces',
    paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.15 },
  });
  map.addLayer({
    id: 'runs', type: 'line', source: 'runs',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 3 },
  });
  map.addLayer({
    id: 'lifts', type: 'line', source: 'lifts',
    paint: { 'line-color': '#5f5f5f', 'line-width': 2, 'line-dasharray': [3, 1.5] },
  });
  map.addLayer({
    id: 'runs-labels', type: 'symbol', source: 'runs',
    filter: ['!=', ['get', 'label'], ''],
    minzoom: 12,
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 350,
      'symbol-sort-key': ['get', 'sort'],
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 15, 12],
      'text-max-angle': 45,
      'text-padding': 4,
    },
    paint: {
      'text-color': ['get', 'color'],
      'text-halo-color': '#ffffff',
      'text-halo-width': 1.75,
    },
  });
  map.addLayer({
    id: 'lifts-labels', type: 'symbol', source: 'lifts',
    filter: ['!=', ['get', 'label'], ''],
    minzoom: 12,
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 350,
      'symbol-sort-key': ['get', 'sort'],
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Bold'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10.5, 15, 12.5],
      'text-max-angle': 45,
      'text-padding': 4,
    },
    paint: {
      'text-color': '#3f3f3f',
      'text-halo-color': '#ffffff',
      'text-halo-width': 1.75,
    },
  });

  // A wider invisible line makes thin lines easy to tap.
  for (const layer of ['runs', 'lifts']) {
    map.addLayer({
      id: `${layer}-hit`, type: 'line', source: layer,
      paint: { 'line-width': 14, 'line-opacity': 0 },
    });
    clickable(map, `${layer}-hit`);
  }
  map.on('click', (event) => {
    const hit = map.queryRenderedFeatures(event.point, { layers: ['lifts-hit', 'runs-hit'] })[0];
    if (!hit) return;
    const i = hit.properties.i as number;
    let content: HTMLElement;
    if (hit.layer.id === 'lifts-hit') {
      const lift = area.lift_lines[i]!;
      content = popupContent(lift.name ?? 'Unnamed lift', [
        liftLabel(lift.type),
        `Vertical: ${format(lift.vertical_m, 'height', units())}`,
      ]);
    } else {
      const run = area.runs[i]!;
      const pitch = run.average_pitch === null ? 'No data' : `${Math.round(run.average_pitch * 100)}%`;
      content = popupContent(run.name ?? run.ref ?? 'Unnamed run', [
        grade(run.difficulty),
        `Length: ${format(run.km, 'length', units())}`,
        `Average pitch: ${pitch}`,
      ]);
    }
    new Popup().setLngLat(event.lngLat).setDOMContent(content).addTo(map);
  });
}

export default function ResortMap({ id, lat, lng }: { id: string; lat: number; lng: number }) {
  const [units] = useUnits();
  const unitsRef = useRef(units);
  unitsRef.current = units;
  const container = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<Area>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetchArea(id).then(setArea, () => setFailed(true));
  }, [id]);

  useEffect(() => {
    if (!area || !container.current) return;
    const bounds = new LngLatBounds();
    for (const run of area.runs) for (const point of run.line) bounds.extend(point);
    for (const lift of area.lift_lines) for (const point of lift.line) bounds.extend(point);
    for (const run of area.run_areas) for (const ring of run.rings) for (const p of ring) bounds.extend(p);
    const map = createMap(
      container.current,
      bounds.isEmpty()
        ? { center: [lng, lat], zoom: 13 }
        : { bounds, fitBoundsOptions: { padding: 30, maxZoom: 15 } },
    );
    if (!map) {
      setFailed(true);
      return;
    }
    map.on('load', () => {
      addTerrain(map);
      draw(map, area, () => unitsRef.current);
    });
    return () => map.remove();
  }, [area, lat, lng]);

  if (failed) return <p className="status">The map could not load.</p>;
  return <div ref={container} className="map" role="region" aria-label="Map of runs and lifts" />;
}
