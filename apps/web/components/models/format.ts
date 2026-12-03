import { en } from '../../lib/i18n/en';

const PRICE = new Set(['input_price', 'output_price', 'cache_read_price']);
const TOKENS = new Set(['context_window', 'max_input_tokens', 'max_output_tokens']);
const FLAGS = new Set(['tool_call', 'reasoning', 'open_weights']);
const MODALITIES = new Set(['input_modalities', 'output_modalities']);
const DATES = new Set(['release_date', 'retirement_date', 'knowledge_cutoff']);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const number = new Intl.NumberFormat('en');

/** A date as "17 Jun 2025" (or "Jan 2025" for a month), from the stored text, without time zones. */
export function formatDate(value: string): string {
  const [year, month, day] = value.split('-');
  const name = MONTHS[Number(month) - 1] ?? month;
  return day ? `${Number(day)} ${name} ${year}` : `${name} ${year}`;
}

/** A price with at least cents, keeping the source's precision (never rounded away). */
function formatPrice(value: string): string {
  const [whole, fraction = ''] = value.split('.');
  return `USD ${number.format(Number(whole))}.${fraction.padEnd(2, '0')}`;
}

/** 1,048,576 → "1.05M"; 128,000 → "128K". */
export function shortTokens(value: string): string {
  const n = Number(value);
  const compact = (x: number) => String(Number(x.toPrecision(3)));
  if (n >= 1_000_000) return `${compact(n / 1_000_000)}M`;
  if (n >= 1_000) return `${compact(n / 1_000)}K`;
  return String(n);
}

/** A stored registry value in words people read. */
export function formatField(field: string, value: string): string {
  const t = en.models;
  if (PRICE.has(field)) return formatPrice(value);
  if (TOKENS.has(field)) return number.format(Number(value));
  if (FLAGS.has(field)) return value === 'true' ? t.yes : t.no;
  if (DATES.has(field)) return formatDate(value);
  if (MODALITIES.has(field)) {
    const words = value.split(',').map((m) => t.modalities[m] ?? m);
    const text = words.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
  if (field === 'status') return value.charAt(0).toUpperCase() + value.slice(1);
  return value;
}

/** `/models/<provider>/<key…>`, keeping the key's slashes as path segments. */
export function modelHref(provider: string, modelKey: string): string {
  return `/models/${encodeURIComponent(provider)}/${modelKey.split('/').map(encodeURIComponent).join('/')}`;
}

export function parseModelPath(segments: readonly string[]): { provider: string; model: string } {
  const [provider = '', ...rest] = segments.map(decodeURIComponent);
  return { provider, model: rest.join('/') };
}
