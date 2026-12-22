import * as Plot from '@observablehq/plot';
import { useEffect, useMemo, useRef, useState } from 'react';
import { countryList, displayName, type CountryNames, type Resort } from '../lib/data';
import { useIndex, useUnits, useUrlState } from '../lib/hooks';
import { isMetric, METRICS, type Metric } from '../lib/metrics';
import { search } from '../lib/query';
import { convert, format, unitLabel, formatPlain } from '../lib/units';
import ResortCard from './ResortCard';
import SearchBox from './SearchBox';

const ACCENT = '#2a78d6';
const INK = '#171717';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  });
  return [ref, width] as const;
}

const shorten = (name: string) => (name.length > 28 ? `${name.slice(0, 27)}…` : name);

export default function Explorer({ countries }: { countries: CountryNames }) {
  const { resorts, failed } = useIndex();
  const [units] = useUnits();
  const [params, setParams] = useUrlState();
  const [chartRef, width] = useWidth();
  const [picked, setPicked] = useState<Resort | null>(null); // resorts without a key

  const metricParam = (name: string, fallback: Metric): Metric => {
    const value = params.get(name) ?? '';
    return isMetric(value) ? value : fallback;
  };
  const x = metricParam('x', 'km');
  const y = metricParam('y', 'max_m');
  const country = params.get('country') ?? '';
  const log = params.get('scale') !== 'linear';
  const unnamed = params.get('unnamed') === 'show';
  const hideUmbrella = params.get('umbrella') === 'hide';
  const key = params.get('r');

  const selected = useMemo(
    () => (key ? resorts?.find((r) => r.key === key) : picked) ?? null,
    [resorts, key, picked],
  );

  // A search hit on a resort without a key arrives as ?q=name.
  useEffect(() => {
    const q = params.get('q');
    if (resorts && q) {
      setPicked(search(resorts, q, 1)[0] ?? null);
      setParams({ q: null });
    }
  }, [resorts, params, setParams]);

  function select(resort: Resort | null) {
    setPicked(resort?.key ? null : resort);
    setParams({ r: resort?.key ?? null });
  }

  const logX = log && METRICS[x].logCapable;
  const logY = log && METRICS[y].logCapable;
  const value = (resort: Resort, metric: Metric) => {
    const raw = resort[metric];
    return raw === null ? null : convert(raw, METRICS[metric].quantity, units);
  };
  const plottable = (r: Resort) =>
    r[x] !== null && r[y] !== null && (!logX || r[x] > 0) && (!logY || r[y] > 0);

  const { pool, points } = useMemo(() => {
    const pool = (resorts ?? []).filter(
      (r) =>
        (unnamed || r.name) &&
        (!hideUmbrella || !r.umbrella) &&
        (!country || r.countries.includes(country)),
    );
    return { pool, points: pool.filter(plottable) };
  }, [resorts, unnamed, hideUmbrella, country, x, y, logX, logY]);

  const extremes = (metric: Metric) =>
    [...points].sort((a, b) => b[metric]! - a[metric]!).slice(0, 5);

  useEffect(() => {
    const element = chartRef.current;
    if (!element || !width) return;
    const px = (r: Resort) => value(r, x);
    const py = (r: Resort) => value(r, y);
    const axisLabel = (metric: Metric, isLog: boolean) => {
      const unit = unitLabel(METRICS[metric].quantity, units);
      return METRICS[metric].label + (unit && ` (${unit})`) + (isLog ? ', log scale' : '');
    };
    const marked = selected && plottable(selected) ? [selected] : [];
    const height = Math.max(360, Math.min(600, width * 0.65));
    // Where a resort falls along an axis, from 0 to 1.
    const position = (metric: Metric, isLog: boolean) => {
      let min = Infinity;
      let max = -Infinity;
      for (const r of points) {
        const v = value(r, metric)!;
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      return (r: Resort) => {
        const v = value(r, metric)!;
        if (max === min) return 0.5;
        return isLog ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
      };
    };
    const across = position(x, logX);
    const up = position(y, logY);
    const rightHalf = (r: Resort) => across(r) > 0.5;
    // Name the highest on each axis, so outliers can be read without hovering.
    // A name is left out if it would overlap one already placed.
    const boxes: { left: number; right: number; y: number }[] = [];
    const place = (r: Resort) => {
      const at = across(r) * (width - 80);
      const length = shorten(displayName(r)).length * 7 + 12;
      const box = {
        left: rightHalf(r) ? at - length : at,
        right: rightHalf(r) ? at : at + length,
        y: up(r) * (height - 70),
      };
      const free = boxes.every(
        (b) => box.right < b.left || box.left > b.right || Math.abs(box.y - b.y) > 16,
      );
      if (free) boxes.push(box);
      return free;
    };
    marked.forEach(place);
    const labelled = [...new Set([...extremes(y).slice(0, 3), ...extremes(x).slice(0, 3)])].filter(
      (r) => r.name && r !== selected && place(r),
    );
    const tick = (v: number) => formatPlain(v, units);
    const scale = (metric: Metric, isLog: boolean) => ({
      type: isLog ? ('log' as const) : ('linear' as const),
      label: axisLabel(metric, isLog),
      grid: true,
      nice: !isLog,
      tickFormat: tick,
      // Ticks at 1, 2 and 5 in each power of ten, or powers of ten alone on narrow screens.
      ...(isLog && {
        ticks: [0.1, 1, 10, 100, 1000]
          .flatMap((decade) => (width < 500 ? [decade] : [decade, 2 * decade, 5 * decade]))
          .filter((t) => {
            const all = points.map((r) => value(r, metric)!);
            return t >= Math.min(...all) && t <= Math.max(...all);
          }),
      }),
    });
    const labels = (data: Resort[], weight: number) =>
      [true, false].map((right) =>
        Plot.text(data.filter((r) => rightHalf(r) === right), {
          x: px,
          y: py,
          text: (r: Resort) => shorten(displayName(r)),
          textAnchor: right ? 'end' : 'start',
          dx: right ? -9 : 9,
          fontWeight: weight,
          fill: INK,
          stroke: 'white',
          strokeWidth: 4,
        }),
      );

    const chart = Plot.plot({
      width,
      height,
      marginLeft: 56,
      marginBottom: 42,
      marginTop: 28,
      style: { fontFamily: 'inherit', fontSize: '12px', fontVariantNumeric: 'tabular-nums' },
      x: scale(x, logX),
      y: scale(y, logY),
      marks: [
        Plot.dot(points.filter((r) => !r.umbrella), { x: px, y: py, r: 3, fill: ACCENT, fillOpacity: 0.45 }),
        // Umbrella areas are told apart by shape, not colour.
        Plot.dot(points.filter((r) => r.umbrella), { x: px, y: py, r: 4, stroke: INK, symbol: 'diamond' }),
        Plot.dot(marked, { x: px, y: py, r: 8, stroke: INK, strokeWidth: 2 }),
        ...labels(labelled, 400),
        ...labels(marked, 600),
        Plot.dot(points, Plot.pointer({ x: px, y: py, r: 5, stroke: INK, strokeWidth: 1.5 })),
        Plot.tip(
          points,
          Plot.pointer({
            x: px,
            y: py,
            title: (r: Resort) =>
              [
                displayName(r),
                countryList(r.countries, countries),
                `${METRICS[x].label}: ${format(r[x], METRICS[x].quantity, units)}`,
                `${METRICS[y].label}: ${format(r[y], METRICS[y].quantity, units)}`,
              ].join('\n'),
          }),
        ),
      ],
    });
    const onClick = () => {
      const hit = chart.value as Resort | null;
      if (hit) select(hit);
    };
    chart.addEventListener('click', onClick);
    element.replaceChildren(chart);
    return () => chart.remove();
  }, [points, selected, width, units, x, y, countries]);

  const options = useMemo(() => {
    const codes = new Set((resorts ?? []).flatMap((r) => r.countries));
    if (country) codes.add(country);
    return [...codes]
      .map((code) => [code, countries[code] ?? code] as const)
      .sort((a, b) => a[1].localeCompare(b[1]));
  }, [resorts, countries, country]);

  if (failed) return <p className="status">The data could not load. Reload the page to try again.</p>;
  if (!resorts) return <p className="status">Loading…</p>;

  const axisSelect = (name: 'x' | 'y', label: string, current: Metric) => (
    <label>
      {label}
      <select value={current} onChange={(e) => setParams({ [name]: e.target.value })}>
        {Object.entries(METRICS).map(([id, metric]) => (
          <option key={id} value={id}>{metric.label}</option>
        ))}
      </select>
    </label>
  );
  const check = (label: string, checked: boolean, name: string, on: string | null, off: string | null) => (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => setParams({ [name]: e.target.checked ? on : off })} />
      {label}
    </label>
  );

  return (
    <>
      <div className="filters">
        {axisSelect('y', 'Vertical axis', y)}
        {axisSelect('x', 'Horizontal axis', x)}
        <label>
          Country
          <select value={country} onChange={(e) => setParams({ country: e.target.value })}>
            <option value="">All countries</option>
            {options.map(([code, name]) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Find a resort</span>
          <SearchBox countries={countries} label="Highlight by name" onSelect={select} />
        </div>
      </div>
      <div className="filters">
        {check('Log scale for length and lifts', log, 'scale', null, 'linear')}
        {check('Include unnamed areas', unnamed, 'unnamed', 'show', null)}
        {check('Hide umbrella areas', hideUmbrella, 'umbrella', 'hide', null)}
      </div>
      <p className="muted" role="status">
        {formatPlain(points.length, units)} of {formatPlain(pool.length, units)} ski areas
        have both values. Select a point for details.
        {!hideUmbrella && ' Diamonds are umbrella areas, which group several resorts.'}
      </p>
      {selected && !plottable(selected) && (
        <p className="muted">The selected area has no point here: it lacks a value for one of these axes.</p>
      )}
      <div className="explore">
        <div ref={chartRef} className="chart" role="img" aria-label={`Scatter plot of ${METRICS[y].label} against ${METRICS[x].label}. The highest values are listed below.`} />
        {selected ? (
          <ResortCard resort={selected} countries={countries} units={units} onClose={() => select(null)} />
        ) : (
          <p className="card muted">No ski area selected.</p>
        )}
      </div>
      {points.length === 0 && <p className="status">Nothing to plot with these filters.</p>}
      <div className="extremes">
        {[...new Set([y, x])].map((metric) => (
          <section key={metric}>
            <h2>Top 5 by {METRICS[metric].label.toLowerCase()}</h2>
            <ol>
              {extremes(metric).map((r) => (
                <li key={r.key ?? `${r.lat},${r.lng}`}>
                  <button className="link" onClick={() => select(r)}>{displayName(r)}</button>
                  <span>{format(r[metric], METRICS[metric].quantity, units)}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
