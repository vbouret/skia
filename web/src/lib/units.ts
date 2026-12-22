export type Units = 'metric' | 'imperial';
export type Quantity = 'length' | 'height' | 'count';

export const NO_DATA = 'No data';

/** Metric writes 12 345,6 and imperial writes 12,345.6. */
export function formatPlain(value: number, units: Units, options?: Intl.NumberFormatOptions): string {
  return value.toLocaleString(units === 'metric' ? 'fr-FR' : 'en-US', options);
}

export function convert(value: number, quantity: Quantity, units: Units): number {
  if (units === 'metric' || quantity === 'count') return value;
  return quantity === 'length' ? value * 0.621371 : value * 3.28084;
}

export function unitLabel(quantity: Quantity, units: Units): string {
  if (quantity === 'count') return '';
  if (quantity === 'length') return units === 'metric' ? 'km' : 'mi';
  return units === 'metric' ? 'm' : 'ft';
}

/** A number in the chosen units, without the unit. */
export function formatNumber(value: number | null, quantity: Quantity, units: Units): string {
  if (value === null) return NO_DATA;
  const converted = convert(value, quantity, units);
  const digits = quantity === 'length' && converted < 100 ? 1 : 0;
  return formatPlain(converted, units, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function format(value: number | null, quantity: Quantity, units: Units): string {
  const number = formatNumber(value, quantity, units);
  const unit = unitLabel(quantity, units);
  return value === null || !unit ? number : `${number} ${unit}`;
}
