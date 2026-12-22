import { LngLatBounds, Popup, type GeoJSONSource, type Map } from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countryList, type CountryNames } from '../lib/data';
import { useUrlState } from '../lib/hooks';
import { clickable, createMap, popupContent } from '../lib/map';

interface Lost {
  name: string | null;
  countries: string[];
  lat: number;
  lng: number;
  downhill: boolean;
}

const features = (areas: Lost[]) => ({
  type: 'FeatureCollection' as const,
  features: areas.map((area) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [area.lng, area.lat] },
    properties: { name: area.name ?? 'Unnamed ski area', countries: area.countries.join(';') },
  })),
});

export default function LostMap({ countries }: { countries: CountryNames }) {
  const [lost, setLost] = useState<Lost[]>();
  const [failed, setFailed] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [map, setMap] = useState<Map>();
  const [params, setParams] = useUrlState();
  const container = useRef<HTMLDivElement>(null);
  const country = params.get('country') ?? '';

  useEffect(() => {
    fetch('/data/lost.json')
      .then((r) => (r.ok ? (r.json() as Promise<Lost[]>) : Promise.reject(new Error())))
      .then(setLost, () => setFailed(true));
  }, []);

  const shown = useMemo(
    () => (lost ?? []).filter((area) => !country || area.countries.includes(country)),
    [lost, country],
  );
  const options = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const area of lost ?? []) {
      for (const code of area.countries) counts[code] = (counts[code] ?? 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [lost]);

  useEffect(() => {
    if (!container.current) return;
    const created = createMap(container.current, { center: [10, 40], zoom: 1 });
    if (!created) {
      setMapFailed(true);
      return;
    }
    created.on('load', () => {
      created.addSource('lost', { type: 'geojson', data: features([]) });
      created.addLayer({
        id: 'lost', type: 'circle', source: 'lost',
        paint: {
          'circle-color': '#1c5cab',
          'circle-opacity': 0.65,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 2.5, 8, 7],
        },
      });
      clickable(created, 'lost');
      created.on('click', 'lost', (event) => {
        const hit = event.features?.[0]?.properties;
        if (!hit) return;
        new Popup()
          .setLngLat(event.lngLat)
          .setDOMContent(
            popupContent(String(hit.name), [countryList(String(hit.countries).split(';'), countries)]),
          )
          .addTo(created);
      });
      setMap(created);
    });
    return () => created.remove();
  }, [countries]);

  useEffect(() => {
    if (!map || !lost) return;
    map.getSource<GeoJSONSource>('lost')?.setData(features(shown));
    if (country && shown.length) {
      const bounds = new LngLatBounds();
      for (const area of shown) bounds.extend([area.lng, area.lat]);
      map.fitBounds(bounds, { padding: 30, maxZoom: 6, animate: false });
    } else {
      map.jumpTo({ center: [10, 40], zoom: 1 });
    }
  }, [map, lost, shown]);

  if (failed) return <p className="status">The data could not load. Reload the page to try again.</p>;

  return (
    <>
      <div className="filters">
        <label>
          Country
          <select value={country} onChange={(e) => setParams({ country: e.target.value })}>
            <option value="">All countries</option>
            {options.map(([code, n]) => (
              <option key={code} value={code}>
                {countries[code] ?? code} ({n})
              </option>
            ))}
          </select>
        </label>
      </div>
      {mapFailed ? (
        <p className="status">The map could not load. The list below does not depend on it.</p>
      ) : (
        <div ref={container} className="map" role="region" aria-label="Map of abandoned ski areas" />
      )}
      {country && (
        <details className="list" open>
          <summary>
            {shown.length} abandoned areas in {countries[country] ?? country}
          </summary>
          <ul className="columns">
            {[...shown]
              .sort((a, b) => (a.name ?? '~').localeCompare(b.name ?? '~'))
              .map((area) => (
                <li key={`${area.lat},${area.lng}`}>
                  <a href={`https://openskimap.org/#14/${area.lat}/${area.lng}`} target="_blank" rel="noreferrer">
                    {area.name ?? 'Unnamed ski area'}
                  </a>
                </li>
              ))}
          </ul>
        </details>
      )}
    </>
  );
}
