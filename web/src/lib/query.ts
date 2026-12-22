import type { Resort } from './data';
import type { Metric } from './metrics';

export function normalize(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** Named resorts matching the text: name starts first, then word starts, then the rest. */
export function search(resorts: Resort[], query: string, limit = 8): Resort[] {
  const needle = normalize(query);
  if (!needle) return [];
  const hits: { resort: Resort; score: number }[] = [];
  for (const resort of resorts) {
    if (!resort.name) continue;
    const name = normalize(resort.name);
    const at = name.indexOf(needle);
    if (at < 0) continue;
    const score = at === 0 ? 0 : /[^\p{L}\p{N}]/u.test(name.charAt(at - 1)) ? 1 : 2;
    hits.push({ resort, score });
  }
  return hits
    .sort((a, b) => a.score - b.score || (b.resort.km ?? 0) - (a.resort.km ?? 0))
    .slice(0, limit)
    .map((hit) => hit.resort);
}

export const SIZES = {
  all: { label: 'Any size', min: 0, max: Infinity },
  small: { label: 'Under 5 km', min: 0, max: 5 },
  medium: { label: '5 to 20 km', min: 5, max: 20 },
  large: { label: '20 to 50 km', min: 20, max: 50 },
  xlarge: { label: '50 to 100 km', min: 50, max: 100 },
  huge: { label: '100 km or more', min: 100, max: Infinity },
} as const;

export type Size = keyof typeof SIZES;

export function isSize(value: string): value is Size {
  return Object.hasOwn(SIZES, value);
}

export type SortKey = Metric | 'name';

export interface RankingOptions {
  country: string;
  size: Size;
  hideUmbrella: boolean;
  sort: SortKey;
  ascending: boolean;
}

/** Ranked resorts after filtering. Missing values sort last in either direction. */
export function rank(resorts: Resort[], options: RankingOptions): Resort[] {
  const { country, size, hideUmbrella, sort, ascending } = options;
  const { min, max } = SIZES[size];
  const direction = ascending ? 1 : -1;
  return resorts
    .filter(
      (r) =>
        r.ranked &&
        (!country || r.countries.includes(country)) &&
        (!hideUmbrella || !r.umbrella) &&
        (r.km ?? 0) >= min &&
        (r.km ?? 0) < max,
    )
    .sort((a, b) => {
      if (sort === 'name') return direction * a.name!.localeCompare(b.name!);
      const x = a[sort];
      const y = b[sort];
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      return direction * (x - y) || a.name!.localeCompare(b.name!);
    });
}
