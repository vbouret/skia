import type { CountryNames, Resort } from '../lib/data';
import { useUnits } from '../lib/hooks';
import { resortPath } from '../lib/links';
import { METRICS, type Metric } from '../lib/metrics';
import { convert, format, unitLabel, formatPlain } from '../lib/units';
import { DifficultyMix, LiftMix } from './Mix';

export interface CountryProfile {
  areas: number;
  ranked_areas: number;
  run_km: number;
  lifts: number;
  difficulty_km: Record<string, number>;
  lift_types: Record<string, number>;
  median_vertical_m: number | null;
  median_max_m: number | null;
  size_km_bins: number[];
  size_counts: number[];
  coverage: { areas_with_km: number; areas_with_vertical: number; areas_with_lifts: number };
}

interface Props {
  code: string;
  countries: CountryNames;
  profile: CountryProfile;
  convention: string | null;
  top: Partial<Record<Metric, Resort[]>>;
}

export default function Country({ code, countries, profile, convention, top }: Props) {
  const [units] = useUnits();
  const count = (n: number) => formatPlain(n, units);
  const name = countries[code] ?? code;
  const { coverage, areas } = profile;
  const size = (km: number) =>
    formatPlain(convert(km, 'length', units), units, { maximumFractionDigits: 0 });
  const unit = unitLabel('length', units);
  const bins = profile.size_km_bins;
  const binLabel = (i: number) =>
    i === 0
      ? `Under ${size(bins[1]!)} ${unit}`
      : i === bins.length - 1
        ? `${size(bins[i]!)} ${unit} or more`
        : `${size(bins[i]!)} to ${size(bins[i + 1]!)} ${unit}`;
  const sized = profile.size_counts.reduce((a, b) => a + b, 0);
  const largest = Math.max(...profile.size_counts, 1);

  return (
    <>
      <dl className="figures">
        <div>
          <dt>Ski areas</dt>
          <dd>{count(areas)}</dd>
          <dd className="muted">{count(profile.ranked_areas)} large enough to rank</dd>
        </div>
        <div>
          <dt>Mapped downhill runs</dt>
          <dd>{format(profile.run_km, 'length', units)}</dd>
          <dd className="muted">{count(coverage.areas_with_km)} of {count(areas)} areas have run data</dd>
        </div>
        <div>
          <dt>Operating lifts</dt>
          <dd>{count(profile.lifts)}</dd>
          <dd className="muted">from {count(coverage.areas_with_lifts)} of {count(areas)} areas</dd>
        </div>
        <div>
          <dt>Typical vertical drop</dt>
          <dd>{format(profile.median_vertical_m, 'height', units)}</dd>
          <dd className="muted">median of ranked resorts</dd>
        </div>
        <div>
          <dt>Typical highest point</dt>
          <dd>{format(profile.median_max_m, 'height', units)}</dd>
          <dd className="muted">median of ranked resorts</dd>
        </div>
      </dl>

      <div className="two">
        <section>
          <h2>Size of ski areas</h2>
          <p className="muted small">
            By mapped run length: {count(sized)} areas with run data, umbrella areas left out.
          </p>
          <table className="compact">
            <thead className="sr-only">
              <tr>
                <th scope="col">Run length</th>
                <th scope="col">Areas</th>
                <th scope="col">Relative size</th>
              </tr>
            </thead>
            <tbody>
              {profile.size_counts.map((n, i) => (
                <tr key={i}>
                  <th scope="row">{binLabel(i)}</th>
                  <td className="num">{count(n)}</td>
                  <td className="meter" aria-hidden="true">
                    <span className="bar" style={{ width: `${(100 * n) / largest}%` }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section>
          <h2>Difficulty mix</h2>
          <p className="muted small">Share of mapped run length.</p>
          <DifficultyMix mix={profile.difficulty_km} convention={convention} />
        </section>
        <section>
          <h2>Lift types</h2>
          <p className="muted small">Lifts on a border are split between countries.</p>
          <LiftMix counts={profile.lift_types} />
        </section>
      </div>

      <h2>Top resorts</h2>
      <p className="muted small">
        Umbrella areas are left out. <a href={`/rankings?country=${code}`}>Full rankings for {name}</a>
      </p>
      <div className="two">
        {(['km', 'vertical_m', 'max_m', 'lifts'] as const).map((metric) => (
          <section key={metric}>
            <h3>By {METRICS[metric].label.toLowerCase()}</h3>
            {top[metric]?.length ? (
              <ol className="leaders">
                {top[metric].map((resort) => (
                  <li key={resort.key}>
                    <a href={resortPath(resort)!}>{resort.name}</a>
                    <span>{format(resort[metric], METRICS[metric].quantity, units)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">No ranked resorts</p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
