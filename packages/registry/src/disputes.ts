import { type Field, INTEGER_FIELDS, PRICE_FIELDS } from './fields';

export type SourceValue = { sourceId: string; value: string };

/** Numbers within this relative difference count as the same (rounding in sources). */
export const PRICE_TOLERANCE = 0.005;

/** Do these sources' current values disagree? Prices and token counts allow 0.5 %; text allows nothing. */
export function valuesDisagree(field: Field, values: readonly SourceValue[]): boolean {
  if (values.length < 2) return false;
  const numeric = PRICE_FIELDS.includes(field) || INTEGER_FIELDS.includes(field);
  if (!numeric) return new Set(values.map((v) => v.value)).size > 1;
  const numbers = values.map((v) => Number(v.value));
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  if (high === low) return false;
  if (low === 0) return true;
  return (high - low) / low > PRICE_TOLERANCE;
}
