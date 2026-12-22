import { countryList, displayName, type CountryNames, type Resort } from '../lib/data';
import { resortPath } from '../lib/links';
import { METRICS, type Metric } from '../lib/metrics';
import { format, type Units } from '../lib/units';

interface Props {
  resort: Resort;
  countries: CountryNames;
  units: Units;
  onClose: () => void;
}

export default function ResortCard({ resort, countries, units, onClose }: Props) {
  const path = resortPath(resort);
  return (
    <section className="card" aria-label="Selected ski area">
      <header>
        <div>
          <h2>{displayName(resort)}</h2>
          <p className="muted">{countryList(resort.countries, countries)}</p>
        </div>
        <button onClick={onClose} aria-label="Clear selection">×</button>
      </header>
      {resort.umbrella && <p className="tag">Umbrella area: groups several resorts</p>}
      {path && (
        <p>
          <a href={path}>Resort page</a>
        </p>
      )}
      <dl>
        {(Object.keys(METRICS) as Metric[]).map((metric) => (
          <div key={metric}>
            <dt>{METRICS[metric].label}</dt>
            <dd>{format(resort[metric], METRICS[metric].quantity, units)}</dd>
          </div>
        ))}
      </dl>
      <p className="muted small">
        Run length is what is mapped, and can differ from the figure a resort advertises.{' '}
        <a
          href={`https://openskimap.org/#14/${resort.lat}/${resort.lng}`}
          target="_blank"
          rel="noreferrer"
        >
          View on OpenSkiMap
        </a>
      </p>
    </section>
  );
}
