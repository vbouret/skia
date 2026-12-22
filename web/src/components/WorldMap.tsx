import { Popup } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { countryList, displayName, type CountryNames } from '../lib/data';
import { useIndex, useUnits } from '../lib/hooks';
import { resortPath } from '../lib/links';
import { clickable, createMap, popupContent } from '../lib/map';
import { format } from '../lib/units';

export default function WorldMap({ countries }: { countries: CountryNames }) {
  const { resorts, failed } = useIndex();
  const [units] = useUnits();
  const unitsRef = useRef(units);
  unitsRef.current = units;
  const container = useRef<HTMLDivElement>(null);
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    if (!resorts || !container.current) return;
    const map = createMap(container.current, { center: [10, 35], zoom: 1 });
    if (!map) {
      setMapFailed(true);
      return;
    }
    map.on('load', () => {
      map.addSource('areas', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: resorts.map((resort, i) => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [resort.lng, resort.lat] },
            properties: { i, km: resort.km ?? 0 },
          })),
        },
      });
      map.addLayer({
        id: 'areas',
        type: 'circle',
        source: 'areas',
        layout: { 'circle-sort-key': ['get', 'km'] },
        paint: {
          'circle-color': '#1c5cab',
          'circle-opacity': 0.65,
          'circle-radius': [
            'interpolate', ['linear'], ['zoom'],
            1, ['interpolate', ['linear'], ['sqrt', ['get', 'km']], 0, 1.5, 33, 7],
            8, ['interpolate', ['linear'], ['sqrt', ['get', 'km']], 0, 4, 33, 20],
          ],
        },
      });
      clickable(map, 'areas');
      map.on('click', 'areas', (event) => {
        const resort = resorts[event.features?.[0]?.properties.i as number];
        if (!resort) return;
        const path = resortPath(resort);
        new Popup()
          .setLngLat([resort.lng, resort.lat])
          .setDOMContent(
            popupContent(
              displayName(resort),
              [
                countryList(resort.countries, countries),
                `Runs: ${format(resort.km, 'length', unitsRef.current)}`,
                `Vertical: ${format(resort.vertical_m, 'height', unitsRef.current)}`,
              ],
              path ? { href: path, text: 'Resort page' } : undefined,
            ),
          )
          .addTo(map);
      });
    });
    return () => map.remove();
  }, [resorts, countries]);

  if (failed || mapFailed) {
    return <p className="status">The map could not load. The rest of the page does not depend on it.</p>;
  }
  return <div ref={container} className="map" role="region" aria-label="Map of ski areas" />;
}
