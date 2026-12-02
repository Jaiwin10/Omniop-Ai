/**
 * Exact decimal handling for prices. Values are moved between units by shifting the decimal point
 * in their written form, never by floating-point multiplication (3e-7 × 1e6 is 0.30000000000000004).
 */

type Parts = { digits: string; exponent: number };

function parse(value: number | string): Parts {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new RangeError('not a finite number');
  }
  const text = typeof value === 'number' ? String(value) : value.trim();
  const match = /^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match || (match[1] === '' && (match[2] ?? '') === '')) {
    throw new RangeError('not a non-negative decimal number');
  }
  const integer = match[1] ?? '';
  const fraction = match[2] ?? '';
  return {
    digits: `${integer}${fraction}`,
    exponent: Number(match[3] ?? 0) - fraction.length,
  };
}

function format({ digits, exponent }: Parts): string {
  const trimmed = digits.replace(/^0+/, '');
  if (trimmed === '') return '0';
  if (exponent >= 0) return `${trimmed}${'0'.repeat(exponent)}`;
  const padded = trimmed.padStart(-exponent + 1, '0');
  const point = padded.length + exponent;
  const integer = padded.slice(0, point);
  const fraction = padded.slice(point).replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer;
}

/** One spelling per non-negative value: no exponent, no leading or trailing zeros. */
export function normalizeDecimal(value: number | string): string {
  return format(parse(value));
}

/** A per-token price as a per-million-tokens price, exactly. */
export function perTokenToPerMillion(value: number | string): string {
  const parts = parse(value);
  return format({ digits: parts.digits, exponent: parts.exponent + 6 });
}
