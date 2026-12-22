import type { CountryNames } from '../lib/data';
import { colorName, CONVENTIONS, DIFFICULTIES, inOrder, isConvention, RUN_COLORS } from '../lib/difficulty';
import { useUnits, useUrlState } from '../lib/hooks';

export interface PitchRow {
  country: string;
  convention: string;
  difficulty: string;
  runs: number;
  pitch_p25: number;
  pitch_median: number;
  pitch_p75: number;
  max_pitch_median: number | null;
}

import { formatPlain } from '../lib/units';

const percent = (v: number | null) => (v === null ? 'No data' : `${Math.round(v * 100)}%`);

export default function Steepness({ rows, countries }: { rows: PitchRow[]; countries: CountryNames }) {
  const [units] = useUnits();
  const [params, setParams] = useUrlState();
  const wantedConvention = params.get('convention');
  const convention = isConvention(wantedConvention) ? wantedConvention : 'europe';
  const inConvention = rows.filter((r) => r.convention === convention);
  const grades = inOrder(Object.fromEntries(inConvention.map((r) => [r.difficulty, 0]))).map(([d]) => d);
  const wanted = params.get('grade') ?? '';
  const grade = grades.includes(wanted) ? wanted : 'intermediate';

  const shown = inConvention
    .filter((r) => r.difficulty === grade)
    .sort((a, b) => b.pitch_median - a.pitch_median);
  const world = shown.find((r) => r.country === 'world');
  // The scale spans the grade shown, so that differences between countries can be seen.
  const low = Math.floor(Math.min(...shown.map((r) => r.pitch_p25)) * 20) / 20;
  const high = Math.ceil(Math.max(...shown.map((r) => r.pitch_p75)) * 20) / 20;
  const span = (v: number) => `${(100 * v) / (high - low)}%`;
  const at = (v: number) => span(v - low);
  const colour = colorName(convention, grade);

  return (
    <>
      <div className="filters">
        <label>
          Colour convention
          <select value={convention} onChange={(e) => setParams({ convention: e.target.value })}>
            {Object.entries(CONVENTIONS).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </label>
        <label>
          Grade
          <select value={grade} onChange={(e) => setParams({ grade: e.target.value })}>
            {grades.map((d) => (
              <option key={d} value={d}>
                {DIFFICULTIES[d]} ({colorName(convention, d)})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">
        The dot is the median run’s average pitch; the line covers the middle half of runs. The
        thin vertical rule marks the world median for this grade and convention.
      </p>
      <table className="pitch">
        <thead>
          <tr>
            <th scope="col">Country</th>
            <th scope="col" className="plot">
              <span>{percent(low)}</span>
              <span>Average pitch</span>
              <span>{percent(high)}</span>
            </th>
            <th scope="col" className="num">Median</th>
            <th scope="col" className="num">Middle half</th>
            <th scope="col" className="num wide">Steepest section</th>
            <th scope="col" className="num">Runs</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.country} className={r.country === 'world' ? 'world' : undefined}>
              <th scope="row">
                {r.country === 'world' ? 'World' : (
                  <a href={`/country/${r.country}`}>{countries[r.country] ?? r.country}</a>
                )}
              </th>
              <td className="plot" aria-hidden="true">
                <div>
                  {world && <i className="reference" style={{ left: at(world.pitch_median) }} />}
                  <i
                    className="range"
                    style={{ left: at(r.pitch_p25), width: span(r.pitch_p75 - r.pitch_p25), background: RUN_COLORS[colour] }}
                  />
                  <i className="dot" style={{ left: at(r.pitch_median), background: RUN_COLORS[colour] }} />
                </div>
              </td>
              <td className="num">{percent(r.pitch_median)}</td>
              <td className="num">{percent(r.pitch_p25)}–{percent(r.pitch_p75)}</td>
              <td className="num wide">{percent(r.max_pitch_median)}</td>
              <td className="num muted">{formatPlain(r.runs, units)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
