export interface Resort {
  key: string | null;
  slug: string | null;
  name: string | null;
  countries: string[];
  lat: number;
  lng: number;
  /** Mapped downhill run length. null means no data, never zero. */
  km: number | null;
  vertical_m: number | null;
  min_m: number | null;
  max_m: number | null;
  lifts: number | null;
  difficulty_km: Record<string, number> | null;
  nordic: boolean;
  ranked: boolean;
  umbrella: boolean;
  part_of: string[];
}

export type CountryNames = Record<string, string>;

export interface IndexFile {
  columns: string[];
  rows: unknown[][];
}

export function parseIndex({ columns, rows }: IndexFile): Resort[] {
  return rows.map(
    (row) => Object.fromEntries(columns.map((column, i) => [column, row[i]])) as unknown as Resort,
  );
}

let index: Promise<Resort[]> | undefined;

export function loadIndex(): Promise<Resort[]> {
  index ??= fetch('/data/index.json')
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<IndexFile>;
    })
    .then(parseIndex)
    .catch((error: unknown) => {
      index = undefined; // allow a retry
      throw error;
    });
  return index;
}

export function countryList(codes: string[], names: CountryNames): string {
  return codes.map((code) => names[code] ?? code).join(', ') || 'Unknown country';
}

export function displayName(resort: Resort): string {
  return resort.name ?? 'Unnamed ski area';
}
