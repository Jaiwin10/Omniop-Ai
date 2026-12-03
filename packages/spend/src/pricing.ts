import type { Database } from '@omniop/db';
import { type ResolvedValue, searchOfferings } from '@omniop/registry';
import { toNano } from './money';

export type Price = {
  inputPerM: string;
  outputPerM: string;
  cachedInputPerM?: string;
  /** The weakest evidence among the prices used. */
  basis: 'verified' | 'agreed' | 'single-source' | 'disputed-max';
};

const STRENGTH: Price['basis'][] = ['verified', 'agreed', 'single-source', 'disputed-max'];

/** A usable price for one field: its resolved value, or the highest source value if disputed. */
function pick(field: ResolvedValue | undefined): { value: string; basis: Price['basis'] } | null {
  if (!field) return null;
  if (field.status === 'disputed') {
    const values = field.sources.map((s) => s.value);
    if (values.length === 0) return null;
    const highest = values.reduce((a, b) => (toNano(b) > toNano(a) ? b : a));
    return { value: highest, basis: 'disputed-max' };
  }
  if (field.value === null || field.status === 'unknown') return null;
  return { value: field.value, basis: field.status };
}

/** Prices for the spend guard from resolved registry fields; null when input or output is unknown. */
export function priceFromFields(fields: Record<string, ResolvedValue>): Price | null {
  const input = pick(fields.input_price);
  const output = pick(fields.output_price);
  if (!input || !output) return null;
  const cached = pick(fields.cache_read_price);
  const used = [input, output, ...(cached ? [cached] : [])];
  const basis = used
    .map((p) => p.basis)
    .reduce((a, b) => (STRENGTH.indexOf(b) > STRENGTH.indexOf(a) ? b : a));
  return {
    inputPerM: input.value,
    outputPerM: output.value,
    ...(cached ? { cachedInputPerM: cached.value } : {}),
    basis,
  };
}

/** The registry's current price for one model of one provider; null when it cannot be priced. */
export async function priceFor(
  db: Database,
  provider: string,
  model: string,
  now: Date,
): Promise<Price | null> {
  const { offerings } = await searchOfferings(db, { q: model, provider, limit: 100, now });
  const offering = offerings.find((o) => o.modelKey === model);
  return offering ? priceFromFields(offering.fields) : null;
}
