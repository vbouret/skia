export type Convention = 'europe' | 'north_america' | 'japan';

export const CONVENTIONS: Record<Convention, string> = {
  europe: 'European',
  north_america: 'North American',
  japan: 'Japanese',
};

export const DIFFICULTIES: Record<string, string> = {
  novice: 'Novice',
  easy: 'Easy',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
  extreme: 'Extreme',
  freeride: 'Freeride',
  other: 'Other',
  unknown: 'Unknown',
};

export const RUN_COLORS: Record<string, string> = {
  green: '#2e8540',
  blue: '#1f6fd1',
  red: '#d0342c',
  black: '#171717',
  orange: '#e8710a',
  grey: '#a3a3a3',
};

const BY_CONVENTION: Record<Convention, Record<string, string>> = {
  europe: { novice: 'green', easy: 'blue', intermediate: 'red' },
  north_america: { novice: 'green', easy: 'green', intermediate: 'blue' },
  japan: { novice: 'green', easy: 'green', intermediate: 'red' },
};

export function isConvention(value: unknown): value is Convention {
  return typeof value === 'string' && Object.hasOwn(CONVENTIONS, value);
}

/** The colour name a grade is signed with under a convention. */
export function colorName(convention: string | null, difficulty: string): string {
  if (difficulty === 'advanced' || difficulty === 'expert') return 'black';
  if (difficulty === 'extreme' || difficulty === 'freeride') return 'orange';
  const local = BY_CONVENTION[isConvention(convention) ? convention : 'europe'];
  return local[difficulty] ?? 'grey';
}

/** Grades present in a mix, easiest first. */
export function inOrder(mix: Record<string, number>): [string, number][] {
  const order = Object.keys(DIFFICULTIES);
  return Object.entries(mix).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
}
