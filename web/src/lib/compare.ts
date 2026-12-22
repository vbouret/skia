export const MAX_COMPARED = 4;

/** Keys from a comma-separated list: valid, unique and no more than fit side by side. */
export function parseKeys(value: string | null): string[] {
  const keys = (value ?? '').split(',').filter((key) => /^[snwr]\d+$/.test(key));
  return [...new Set(keys)].slice(0, MAX_COMPARED);
}
