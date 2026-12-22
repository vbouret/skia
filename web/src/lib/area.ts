import type { Resort } from './data';

export type Percentiles = Partial<Record<'vertical_m' | 'max_m' | 'km' | 'lifts', number>>;

export interface Run {
  name: string | null;
  ref: string | null;
  difficulty: string | null;
  color: string | null;
  km: number;
  average_pitch: number | null;
  line: [number, number][];
}

export interface RunArea {
  name: string | null;
  difficulty: string | null;
  color: string | null;
  rings: [number, number][][];
}

export interface LiftLine {
  name: string | null;
  type: string;
  vertical_m: number | null;
  length_m: number | null;
  line: [number, number][];
}

export interface AreaSummary extends Resort {
  difficulty_runs: Record<string, number>;
  lift_types: Record<string, { count: number; km: number }>;
  convention: string | null;
  websites: string[];
  members: string[];
  percentiles: Record<string, Percentiles>;
}

export interface Area extends AreaSummary {
  runs: Run[];
  run_areas: RunArea[];
  lift_lines: LiftLine[];
}

export async function fetchArea(key: string): Promise<Area> {
  const response = await fetch(`/data/areas/${encodeURIComponent(key)}.json`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<Area>;
}
