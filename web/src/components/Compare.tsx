import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { fetchArea, type Area } from '../lib/area';
import { MAX_COMPARED, parseKeys } from '../lib/compare';
import { countryList, type CountryNames } from '../lib/data';
import { colorName, DIFFICULTIES, inOrder, RUN_COLORS } from '../lib/difficulty';
import { useCompare, useUnits, useUrlState } from '../lib/hooks';
import { liftLabel } from '../lib/lifts';
import { resortPath } from '../lib/links';
import { METRICS, type Metric } from '../lib/metrics';
import { format } from '../lib/units';
import { DifficultyBar } from './Mix';
import SearchBox from './SearchBox';

export default function Compare({ countries }: { countries: CountryNames }) {
  const [units] = useUnits();
  const [keys, setKeys] = useCompare();
  const [params, setParams] = useUrlState();
  const [areas, setAreas] = useState<Record<string, Area | null>>({});
  const [copied, setCopied] = useState(false);
  const started = useRef(false);

  // A shared link replaces the stored list; afterwards the address follows the list.
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      const shared = parseKeys(params.get('ids'));
      if (shared.length) {
        setKeys(shared);
        return;
      }
    }
    const ids = keys.join(',');
    if ((params.get('ids') ?? '') !== ids) setParams({ ids: ids || null });
    setCopied(false);
  }, [keys]);

  useEffect(() => {
    for (const key of keys) {
      if (key in areas) continue;
      fetchArea(key).then(
        (area) => setAreas((all) => ({ ...all, [key]: area })),
        () => setAreas((all) => ({ ...all, [key]: null })),
      );
    }
  }, [keys]);

  const shown = keys.map((key) => areas[key]).filter((a): a is Area => Boolean(a));
  const missing = keys.filter((key) => areas[key] === null);
  const loading = keys.some((key) => areas[key] === undefined);

  const grades = inOrder(Object.fromEntries(shown.flatMap((a) => Object.keys(a.difficulty_km ?? {}).map((d) => [d, 0]))));
  const types = [...new Set(shown.flatMap((a) => Object.keys(a.lift_types)))];
  const best = (metric: Metric) => {
    const values = shown.map((a) => a[metric]).filter((v): v is number => v !== null);
    return values.length > 1 && metric !== 'min_m' ? Math.max(...values) : null;
  };
  const share = (area: Area, grade: string) => {
    const total = Object.values(area.difficulty_km ?? {}).reduce((a, b) => a + b, 0);
    return total ? `${Math.round((100 * (area.difficulty_km![grade] ?? 0)) / total)}%` : 'No data';
  };

  return (
    <>
      <div className="filters">
        {keys.length < MAX_COMPARED ? (
          <div className="field">
            <span>Add a resort</span>
            <SearchBox
              countries={countries}
              label="Search by name"
              onSelect={(resort) => resort.key && setKeys([...keys, resort.key])}
            />
          </div>
        ) : (
          <p className="muted">Four resorts is the most. Remove one to add another.</p>
        )}
        {shown.length > 1 && (
          <button
            onClick={() => navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}
          >
            {copied ? 'Link copied' : 'Copy link'}
          </button>
        )}
      </div>
      {missing.length > 0 && (
        <p className="muted" role="status">
          Some resorts could not be loaded.{' '}
          <button className="link" onClick={() => setKeys(keys.filter((k) => !missing.includes(k)))}>
            Remove them
          </button>
        </p>
      )}
      {loading && <p className="status">Loading…</p>}
      {keys.length === 0 && <p className="status">Add two to four resorts to see them side by side.</p>}
      {shown.length > 0 && (
        <div className="table-scroll">
          <table className="compare" style={{ '--columns': shown.length } as CSSProperties}>
            <thead>
              <tr>
                <td />
                {shown.map((area) => (
                  <th key={area.key} scope="col">
                    <a href={resortPath(area) ?? '/compare'}>{area.name}</a>
                    <small>{countryList(area.countries, countries)}</small>
                    {area.umbrella && <small>Umbrella area</small>}
                    <button onClick={() => setKeys(keys.filter((k) => k !== area.key))} aria-label={`Remove ${area.name}`}>
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(Object.keys(METRICS) as Metric[]).map((metric) => (
                <tr key={metric}>
                  <th scope="row">{METRICS[metric].label}</th>
                  {shown.map((area) => {
                    const world = metric === 'min_m' ? undefined : area.percentiles.world?.[metric];
                    return (
                      <td key={area.key} className={area[metric] !== null && area[metric] === best(metric) ? 'best' : undefined}>
                        {format(area[metric], METRICS[metric].quantity, units)}
                        {world !== undefined && <small>beats {world}%</small>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="group"><th scope="colgroup" colSpan={shown.length + 1}>Difficulty, share of run length</th></tr>
              <tr>
                <th scope="row">Mix</th>
                {shown.map((area) => (
                  <td key={area.key}>
                    {area.difficulty_km ? <DifficultyBar mix={area.difficulty_km} convention={area.convention} /> : 'No data'}
                  </td>
                ))}
              </tr>
              {grades.map(([grade]) => (
                <tr key={grade}>
                  <th scope="row">{DIFFICULTIES[grade] ?? grade}</th>
                  {shown.map((area) => {
                    const colour = colorName(area.convention, grade);
                    return (
                      <td key={area.key}>
                        <span className="swatch" style={{ background: RUN_COLORS[colour] }} />
                        {share(area, grade)}
                        <span className="muted"> {colour !== 'grey' && colour}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="group"><th scope="colgroup" colSpan={shown.length + 1}>Lifts by type</th></tr>
              {types.map((type) => (
                <tr key={type}>
                  <th scope="row">{liftLabel(type)}</th>
                  {shown.map((area) => (
                    // No lifts mapped at all is missing data; otherwise the type is absent.
                    <td key={area.key}>{area.lifts === null ? 'No data' : (area.lift_types[type]?.count ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
