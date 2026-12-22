import { useUnits } from '../lib/hooks';

export default function UnitToggle() {
  const [units, setUnits] = useUnits();
  return (
    <div className="toggle" role="group" aria-label="Units">
      {(['metric', 'imperial'] as const).map((option) => (
        <button key={option} aria-pressed={units === option} onClick={() => setUnits(option)}>
          {option === 'metric' ? 'Metric' : 'Imperial'}
        </button>
      ))}
    </div>
  );
}
