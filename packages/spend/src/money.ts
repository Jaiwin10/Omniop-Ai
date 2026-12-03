import type { ChatTurn, Usage } from '@omniop/providers';

/** USD amounts are carried as BigInt nano-dollars (1e-9 USD); every rounding goes up. */
const SCALE = 9;
const NANO = 10n ** BigInt(SCALE);
const MILLION = 1_000_000n;

export type PriceInput = { inputPerM: string; outputPerM: string; cachedInputPerM?: string };

/** A plain non-negative decimal string (e.g. `0.30`) in nano-dollars, rounded up past 9 places. */
export function toNano(usd: string): bigint {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(usd.trim());
  if (!match) throw new RangeError('not a plain non-negative decimal');
  const whole = BigInt(match[1] ?? '0');
  const fraction = match[2] ?? '';
  const kept = BigInt(fraction.slice(0, SCALE).padEnd(SCALE, '0'));
  const dropped = /[1-9]/.test(fraction.slice(SCALE)) ? 1n : 0n;
  return whole * NANO + kept + dropped;
}

/** Nano-dollars as a USD string with exactly 9 decimals. */
export function fromNano(nano: bigint): string {
  const whole = nano / NANO;
  const fraction = (nano % NANO).toString().padStart(SCALE, '0');
  return `${whole}.${fraction}`;
}

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/** The cost of `tokens` at a per-1M-token price, in nano-dollars, rounded up. */
const tokensCost = (tokens: number, perM: string) =>
  ceilDiv(BigInt(tokens) * toNano(perM), MILLION);

/**
 * What a call cost. `cachedInputTokens` are part of `inputTokens`; they are charged at the cached
 * price when one is known, otherwise at the input price.
 */
export function costNano(price: PriceInput, usage: Usage): bigint {
  const cached = Math.min(usage.cachedInputTokens, usage.inputTokens);
  const uncached = usage.inputTokens - cached;
  const all =
    BigInt(uncached) * toNano(price.inputPerM) +
    BigInt(cached) * toNano(price.cachedInputPerM ?? price.inputPerM) +
    BigInt(usage.outputTokens) * toNano(price.outputPerM);
  return ceilDiv(all, MILLION);
}

/** The most a call can cost: every input byte as a token, and every allowed output token. */
export function worstCaseNano(price: PriceInput, inputTokens: number, maxOutputTokens: number) {
  return tokensCost(inputTokens, price.inputPerM) + tokensCost(maxOutputTokens, price.outputPerM);
}

const PER_MESSAGE = 16;

/** An upper bound on input tokens: UTF-8 bytes (a token is at least one byte) plus framing. */
export function inputBound(system: string | undefined, turns: readonly ChatTurn[]): number {
  const bytes = (text: string) => Buffer.byteLength(text, 'utf8') + PER_MESSAGE;
  return turns.reduce((sum, turn) => sum + bytes(turn.text), system ? bytes(system) : 0);
}
