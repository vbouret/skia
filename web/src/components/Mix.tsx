import { colorName, DIFFICULTIES, inOrder, RUN_COLORS } from '../lib/difficulty';
import { liftLabel } from '../lib/lifts';
import { useUnits } from '../lib/hooks';
import { format, formatPlain } from '../lib/units';

const percent = (share: number) => (share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`);

export function DifficultyBar({ mix, convention }: { mix: Record<string, number>; convention: string | null }) {
  const total = Object.values(mix).reduce((a, b) => a + b, 0);
  return (
    <div className="stack" aria-hidden="true">
      {inOrder(mix).map(([difficulty, km]) =>
        km > 0 ? (
          <span
            key={difficulty}
            style={{ flexGrow: km / total, background: RUN_COLORS[colorName(convention, difficulty)] }}
          />
        ) : null,
      )}
    </div>
  );
}

/** Run length by grade. The text carries the meaning; colour only repeats it. */
export function DifficultyMix({ mix, convention }: { mix: Record<string, number> | null; convention: string | null }) {
  const [units] = useUnits();
  const total = Object.values(mix ?? {}).reduce((a, b) => a + b, 0);
  if (!mix || total === 0) return <p className="muted">No data</p>;
  return (
    <>
      <DifficultyBar mix={mix} convention={convention} />
      <table className="compact">
        <thead>
          <tr>
            <th scope="col">Grade</th>
            <th scope="col" className="num">Run length</th>
            <th scope="col" className="num">Share</th>
          </tr>
        </thead>
        <tbody>
          {inOrder(mix).map(([difficulty, km]) => {
            const colour = colorName(convention, difficulty);
            return (
              <tr key={difficulty}>
                <th scope="row">
                  <span className="swatch" style={{ background: RUN_COLORS[colour] }} />
                  {DIFFICULTIES[difficulty] ?? difficulty}
                  {colour !== 'grey' && <span className="muted"> · {colour}</span>}
                </th>
                <td className="num">{format(km, 'length', units)}</td>
                <td className="num">{percent(km / total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

export function LiftMix({ counts }: { counts: Record<string, number> }) {
  const [units] = useUnits();
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return <p className="muted">No data</p>;
  const max = rows[0]![1];
  return (
    <table className="compact">
      <thead className="sr-only">
        <tr>
          <th scope="col">Type</th>
          <th scope="col">Lifts</th>
          <th scope="col">Relative size</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([type, n]) => (
          <tr key={type}>
            <th scope="row">{liftLabel(type)}</th>
            <td className="num">{formatPlain(Math.round(n), units)}</td>
            <td className="meter" aria-hidden="true">
              <span className="bar" style={{ width: `${(100 * n) / max}%` }} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
