import type { Quantity } from './units';

export const METRICS = {
  km: { label: 'Run length', quantity: 'length', logCapable: true },
  vertical_m: { label: 'Vertical drop', quantity: 'height', logCapable: false },
  max_m: { label: 'Highest point', quantity: 'height', logCapable: false },
  min_m: { label: 'Lowest point', quantity: 'height', logCapable: false },
  lifts: { label: 'Lifts', quantity: 'count', logCapable: true },
} as const satisfies Record<string, { label: string; quantity: Quantity; logCapable: boolean }>;

export type Metric = keyof typeof METRICS;

export function isMetric(value: string): value is Metric {
  return Object.hasOwn(METRICS, value);
}
