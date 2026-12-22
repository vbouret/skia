import type { AreaSummary, Percentiles } from '../lib/area';
import type { CountryNames } from '../lib/data';
import { useCompare, useUnits } from '../lib/hooks';
import { MAX_COMPARED } from '../lib/compare';
import { METRICS, type Metric } from '../lib/metrics';
import { format } from '../lib/units';

const BEATS: Record<keyof Percentiles, string> = {
  vertical_m: 'Larger than',
  max_m: 'Higher than',
  km: 'Longer than',
  lifts: 'More than',
};

export function KeyFigures({ area, countries }: { area: AreaSummary; countries: CountryNames }) {
  const [units] = useUnits();
  const groups = [...area.countries.filter((c) => area.percentiles[c]), 'world'];
  return (
    <dl className="figures">
      {(Object.keys(METRICS) as Metric[]).map((metric) => (
        <div key={metric}>
          <dt>{METRICS[metric].label}</dt>
          <dd>{format(area[metric], METRICS[metric].quantity, units)}</dd>
          {metric !== 'min_m' &&
            groups.map((group) => {
              const value = area.percentiles[group]?.[metric];
              return value === undefined ? null : (
                <dd key={group} className="muted">
                  {BEATS[metric]} {value}% of resorts{' '}
                  {group === 'world' ? 'worldwide' : `in ${countries[group] ?? group}`}
                </dd>
              );
            })}
        </div>
      ))}
    </dl>
  );
}

export function CompareButton({ id }: { id: string }) {
  const [keys, setKeys] = useCompare();
  const added = keys.includes(id);
  const full = !added && keys.length >= MAX_COMPARED;
  return (
    <p className="actions">
      <button
        aria-pressed={added}
        disabled={full}
        onClick={() => setKeys(added ? keys.filter((k) => k !== id) : [...keys, id])}
      >
        {added ? 'Added to compare' : 'Add to compare'}
      </button>
      {keys.length > 0 && <a href="/compare">Compare {keys.length} selected</a>}
      {full && <span className="muted">Four is the most. Remove one first.</span>}
    </p>
  );
}
