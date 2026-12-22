import { useState } from 'react';
import { useUnits } from '../lib/hooks';
import { format, formatNumber, formatPlain, unitLabel } from '../lib/units';

export interface CountryRow {
  code: string;
  name: string;
  areas: number;
  run_km: number;
  lifts: number;
  areas_with_km: number;
  areas_with_lifts: number;
}

export interface World {
  areas: number;
  run_km: number;
  lifts: number;
  areas_with_km: number;
  areas_with_lifts: number;
}


export function WorldFigures({ world }: { world: World }) {
  const [units] = useUnits();
  const count = (n: number) => formatPlain(n, units);
  const coverage = (n: number) => `from ${count(n)} of ${count(world.areas)} areas`;
  return (
    <dl className="figures">
      <div>
        <dt>Operating downhill ski areas</dt>
        <dd>{count(world.areas)}</dd>
        <dd className="muted">in this snapshot</dd>
      </div>
      <div>
        <dt>Mapped downhill runs</dt>
        <dd>{format(world.run_km, 'length', units)}</dd>
        <dd className="muted">{count(world.areas_with_km)} of {count(world.areas)} areas have run data</dd>
      </div>
      <div>
        <dt>Operating lifts</dt>
        <dd>{count(world.lifts)}</dd>
        <dd className="muted">{coverage(world.areas_with_lifts)}</dd>
      </div>
    </dl>
  );
}

const COLUMNS = [
  { id: 'areas', label: 'Ski areas' },
  { id: 'run_km', label: 'Run length' },
  { id: 'lifts', label: 'Lifts' },
] as const;

export function CountryTable({ rows }: { rows: CountryRow[] }) {
  const [units] = useUnits();
  const [sort, setSort] = useState<(typeof COLUMNS)[number]['id']>('run_km');
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort((a, b) => b[sort] - a[sort]);
  const max = Math.max(...rows.map((row) => row[sort]));
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Country</th>
              {COLUMNS.map(({ id, label }) => (
                <th key={id} scope="col" className="num" aria-sort={sort === id ? 'descending' : 'none'}>
                  <button onClick={() => setSort(id)}>
                    {label}
                    {id === 'run_km' && ` (${unitLabel('length', units)})`}
                    {sort === id && ' ↓'}
                  </button>
                </th>
              ))}
              <th scope="col" className="bar-cell">
                <span className="sr-only">Relative size</span>
              </th>
              <th scope="col" className="num">With run data</th>
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, all ? undefined : 15).map((row) => (
              <tr key={row.code}>
                <th scope="row">
                  <a href={`/country/${row.code}`}>{row.name}</a>
                </th>
                <td className="num">{formatPlain(row.areas, units)}</td>
                <td className="num">{formatNumber(row.run_km, 'length', units)}</td>
                <td className="num">{formatPlain(row.lifts, units)}</td>
                <td className="bar-cell" aria-hidden="true">
                  <span className="bar" style={{ width: `${(100 * row[sort]) / max}%` }} />
                </td>
                <td className="num muted">
                  {formatPlain(row.areas_with_km, units)} of {formatPlain(row.areas, units)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="more" onClick={() => setAll(!all)}>
        {all ? 'Show top 15' : `Show all ${rows.length} countries`}
      </button>
    </>
  );
}
