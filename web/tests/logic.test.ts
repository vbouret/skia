import { describe, expect, it } from 'vitest';
import { parseKeys } from '../src/lib/compare';
import { parseIndex, type Resort } from '../src/lib/data';
import { colorName, inOrder } from '../src/lib/difficulty';
import { resortPath } from '../src/lib/links';
import { rank, search, type RankingOptions } from '../src/lib/query';
import { format } from '../src/lib/units';

const resort = (name: string | null, more: Partial<Resort> = {}): Resort => ({
  key: name, slug: null, name, countries: ['FR'], lat: 0, lng: 0, km: 10, vertical_m: 500,
  min_m: 1000, max_m: 1500, lifts: 5, difficulty_km: null, nordic: false, ranked: true,
  umbrella: false, part_of: [], ...more,
});
const names = (resorts: Resort[]) => resorts.map((r) => r.name);
const base: RankingOptions = {
  country: '', size: 'all', hideUmbrella: false, sort: 'vertical_m', ascending: false,
};

describe('parseIndex', () => {
  it('turns rows into records and keeps missing values as null', () => {
    const [first] = parseIndex({ columns: ['name', 'km'], rows: [['A', null]] });
    expect(first).toEqual({ name: 'A', km: null });
  });
});

describe('format', () => {
  it('never shows missing as zero', () => {
    expect(format(null, 'length', 'metric')).toBe('No data');
    expect(format(0, 'height', 'metric')).toBe('0 m');
  });
  it('converts to imperial', () => {
    expect(format(1000, 'height', 'imperial')).toBe('3,281 ft');
    expect(format(100, 'length', 'imperial')).toBe('62.1 mi');
  });
});

describe('search', () => {
  const all = [resort('Les Arcs'), resort('Arcalis'), resort('Val Marc'), resort('Méribel'), resort(null)];
  it('puts name starts before word starts before other matches', () => {
    expect(names(search(all, 'arc'))).toEqual(['Arcalis', 'Les Arcs', 'Val Marc']);
  });
  it('ignores accents and case', () => {
    expect(names(search(all, 'MERI'))).toEqual(['Méribel']);
  });
  it('returns nothing for a blank query', () => {
    expect(search(all, '  ')).toEqual([]);
  });
});

describe('rank', () => {
  const all = [
    resort('Low', { vertical_m: 100 }),
    resort('Unknown', { vertical_m: null }),
    resort('High', { vertical_m: 900, countries: ['CH', 'FR'], km: 200, umbrella: true }),
    resort('Small', { ranked: false }),
  ];
  it('sorts missing values last in both directions', () => {
    expect(names(rank(all, base))).toEqual(['High', 'Low', 'Unknown']);
    expect(names(rank(all, { ...base, ascending: true }))).toEqual(['Low', 'High', 'Unknown']);
  });
  it('filters by country, size and umbrella', () => {
    expect(names(rank(all, { ...base, country: 'CH' }))).toEqual(['High']);
    expect(names(rank(all, { ...base, size: 'huge' }))).toEqual(['High']);
    expect(names(rank(all, { ...base, hideUmbrella: true }))).toEqual(['Low', 'Unknown']);
  });
});

describe('resortPath', () => {
  it('joins the source id and the name, or uses the id alone', () => {
    expect(resortPath({ key: 's28', slug: 'whistler', name: 'Whistler' })).toBe('/resort/s28-whistler');
    expect(resortPath({ key: 'w1', slug: null, name: 'ガーラ' })).toBe('/resort/w1');
  });
  it('gives no page to areas without a name or id', () => {
    expect(resortPath({ key: null, slug: 'a', name: 'A' })).toBeNull();
    expect(resortPath({ key: 's1', slug: null, name: null })).toBeNull();
  });
});

describe('parseKeys', () => {
  it('drops junk and repeats, and keeps four at most', () => {
    expect(parseKeys('s1,s1,../x,w2,r3,n4,s5')).toEqual(['s1', 'w2', 'r3', 'n4']);
    expect(parseKeys(null)).toEqual([]);
  });
});

describe('difficulty', () => {
  it('colours a grade by local convention', () => {
    expect(colorName('europe', 'easy')).toBe('blue');
    expect(colorName('north_america', 'easy')).toBe('green');
    expect(colorName('japan', 'intermediate')).toBe('red');
    expect(colorName(null, 'other')).toBe('grey');
  });
  it('orders grades from easiest', () => {
    expect(inOrder({ expert: 1, novice: 2 }).map(([d]) => d)).toEqual(['novice', 'expert']);
  });
});
