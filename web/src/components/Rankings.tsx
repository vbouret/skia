import { Fragment, useMemo, useState } from 'react';
import { countryList, type CountryNames } from '../lib/data';
import { useIndex, useUnits, useUrlState } from '../lib/hooks';
import { resortPath } from '../lib/links';
import { METRICS, type Metric } from '../lib/metrics';
import { isSize, rank, SIZES, type Size, type SortKey } from '../lib/query';
import { formatNumber, formatPlain, unitLabel } from '../lib/units';

const COLUMNS: Metric[] = ['vertical_m', 'max_m', 'km', 'lifts'];
const PAGE = 100;

export default function Rankings({ countries }: { countries: CountryNames }) {
  const { resorts, failed } = useIndex();
  const [units] = useUnits();
  const [params, setParams] = useUrlState();
  const [limit, setLimit] = useState(PAGE);

  const country = params.get('country') ?? '';
  const sizeParam = params.get('size') ?? '';
  const size: Size = isSize(sizeParam) ? sizeParam : 'all';
  const sortParam = params.get('sort') ?? '';
  const sort: SortKey =
    sortParam === 'name' || COLUMNS.includes(sortParam as Metric) ? (sortParam as SortKey) : 'vertical_m';
  const ascending = params.get('order') === 'asc';
  const hideUmbrella = params.get('umbrella') === 'hide';

  const rows = useMemo(
    () => rank(resorts ?? [], { country, size, hideUmbrella, sort, ascending }),
    [resorts, country, size, hideUmbrella, sort, ascending],
  );
  const options = useMemo(() => {
    const codes = new Set((resorts ?? []).filter((r) => r.ranked).flatMap((r) => r.countries));
    if (country) codes.add(country);
    return [...codes]
      .map((code) => [code, countries[code] ?? code] as const)
      .sort((a, b) => a[1].localeCompare(b[1]));
  }, [resorts, countries, country]);

  if (failed) return <p className="status">The data could not load. Reload the page to try again.</p>;
  if (!resorts) return <p className="status">Loading…</p>;

  function change(changes: Record<string, string | null>) {
    setLimit(PAGE);
    setParams(changes);
  }

  function sortBy(column: SortKey) {
    // A new column starts with the largest first, names from A.
    const nextAscending = column === sort ? !ascending : column === 'name';
    change({ sort: column, order: nextAscending ? 'asc' : null });
  }

  function header(column: SortKey, label: string, className?: string) {
    const active = sort === column;
    return (
      <th
        scope="col"
        className={className}
        aria-sort={active ? (ascending ? 'ascending' : 'descending') : 'none'}
      >
        <button onClick={() => sortBy(column)}>
          {label}
          {active && (ascending ? ' ↑' : ' ↓')}
        </button>
      </th>
    );
  }

  const withValue = sort === 'name' ? rows.length : rows.filter((r) => r[sort] !== null).length;

  return (
    <>
      <div className="filters">
        <label>
          Country
          <select value={country} onChange={(e) => change({ country: e.target.value })}>
            <option value="">All countries</option>
            {options.map(([code, name]) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Size (run length)
          <select value={size} onChange={(e) => change({ size: e.target.value === 'all' ? null : e.target.value })}>
            {Object.entries(SIZES).map(([id, { label }]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={hideUmbrella}
            onChange={(e) => change({ umbrella: e.target.checked ? 'hide' : null })}
          />
          Hide umbrella areas
        </label>
      </div>
      <p className="muted" role="status">
        {formatPlain(rows.length, units)} resorts
        {sort !== 'name' &&
          `, ${formatPlain(withValue, units)} with data for ${METRICS[sort].label.toLowerCase()}`}
      </p>
      <div className="table-scroll">
        <table className="rankings">
          <thead>
            <tr>
              <th scope="col" className="num">#</th>
              {header('name', 'Resort')}
              {COLUMNS.map((column) => {
                const unit = unitLabel(METRICS[column].quantity, units);
                return (
                  <Fragment key={column}>
                    {header(column, METRICS[column].label + (unit && ` (${unit})`), 'num')}
                  </Fragment>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((resort, i) => (
              <tr key={resort.key}>
                <td className="num muted">{sort !== 'name' && resort[sort] === null ? '–' : i + 1}</td>
                <th scope="row">
                  <a href={resortPath(resort)!}>{resort.name}</a>
                  {resort.umbrella && <span className="tag">Umbrella</span>}
                  <small>{countryList(resort.countries, countries)}</small>
                </th>
                {COLUMNS.map((column) => (
                  <td key={column} className={resort[column] === null ? 'num muted' : 'num'}>
                    {formatNumber(resort[column], METRICS[column].quantity, units)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="status">No resort matches these filters.</p>}
      {rows.length > limit && (
        <button className="more" onClick={() => setLimit(limit + PAGE)}>Show {PAGE} more</button>
      )}
    </>
  );
}
