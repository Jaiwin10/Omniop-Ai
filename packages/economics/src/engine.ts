import type { BlueprintOption, EconomicsInputs, Scenario } from '@omniop/contracts';
import { fromNano, toNano } from '@omniop/spend/money';

/** The audience sizes every option is priced at. */
export const SCALES = [100, 1000, 10000, 100000] as const;

/** One audience size. Every amount is in the currency of the person's figures. */
export type EconomicsRow = {
  people: number;
  payingCustomers: number;
  ai: string;
  other: string;
  fees: string;
  total: string;
  perPerson: string;
  revenue: string;
  /** Signed: a leading minus when running it costs more than it earns. */
  margin: string;
};
export type EconomicsResult = { rows: EconomicsRow[]; breakEven: number | null; notes: string[] };

const MILLION = 1_000_000n;
/** 1, in billionths, the unit all amounts and the exchange rate are held in. */
const ONE = 1_000_000_000n;
const MAX_PEOPLE = 1_000_000_000;
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;
/** A percentage with at most two decimals, in hundredths of a percent (2.9 → 290). */
const basis = (percent: number) => BigInt(Math.round(percent * 100));
const signed = (nano: bigint) => (nano < 0n ? `-${fromNano(-nano)}` : fromNano(nano));

/**
 * Running cost, revenue and margin of one architecture option, from the person's own figures and
 * a what-if scenario. Exact maths in billionths; costs round up; no model is involved.
 */
export function economicsFor(input: {
  option: BlueprintOption;
  inputs: EconomicsInputs;
  scenario: Scenario;
  usesPerPerson: number;
  /**
   * How much of the figures' currency one US dollar buys (from an official, dated rate). AI prices
   * are in dollars, so figures in another currency need it; without it there is nothing honest to
   * show.
   */
  perUsd?: string;
}): EconomicsResult {
  const { option, inputs, scenario } = input;
  const inDollars = (inputs.currency ?? 'USD') === 'USD';
  if (!inDollars && !input.perUsd) throw new Error('Figures in another currency need a rate.');
  const perUsd = inDollars ? ONE : toNano(input.perUsd ?? '');
  const priced = option.choices.filter((c) => c.kind === 'model' && c.model);
  const notes: string[] = [];
  const gaps = option.choices.filter((c) => c.kind === 'gap').length;
  if (gaps > 0) {
    notes.push(
      gaps === 1
        ? '1 part has no priced option and is not included.'
        : `${gaps} parts have no priced option and are not included.`,
    );
  }
  if (scenario.cacheReusePercent > 0) {
    for (const c of priced) {
      if (!c.model?.cachedInputPerM) {
        notes.push(
          `${c.model?.displayName} has no cached price listed, so cache reuse saves nothing on it.`,
        );
      }
    }
  }

  // Cost per call of every priced part, in nano-dollars × tokens (divided by a million later).
  const cache = BigInt(scenario.cacheReusePercent);
  const perCall = priced.map((c) => {
    const model = c.model as NonNullable<typeof c.model>;
    return {
      input: BigInt(c.tokensInPerCall),
      output: BigInt(c.tokensOutPerCall),
      inPrice: toNano(model.inputPerM),
      cachedPrice: model.cachedInputPerM ? toNano(model.cachedInputPerM) : null,
      outPrice: toNano(model.outputPerM),
    };
  });
  const change = BigInt(100 + scenario.aiPriceChangePercent);
  const calls = (people: number) =>
    BigInt(people) * BigInt(input.usesPerPerson) * BigInt(scenario.usageMultiplier);

  const aiNano = (people: number) => {
    const n = calls(people);
    let sum = 0n;
    for (const p of perCall) {
      const inTokens = n * p.input;
      const cached = p.cachedPrice === null ? 0n : (inTokens * cache) / 100n;
      sum +=
        (inTokens - cached) * p.inPrice +
        cached * (p.cachedPrice ?? 0n) +
        n * p.output * p.outPrice;
    }
    return ceilDiv(sum * change * perUsd, 100n * MILLION * ONE);
  };

  const price = toNano(inputs.pricePerCustomer);
  const feeFixed = toNano(inputs.paymentFeeFixed);
  const feeBasis = basis(inputs.paymentFeePercent);
  const payingBasis = basis(inputs.payingPercent);
  const other = toNano(inputs.hostingMonthly) + toNano(inputs.otherMonthly);

  const at = (people: number) => {
    const paying = (BigInt(people) * payingBasis) / 10_000n;
    const revenue = paying * price;
    // No payment, no payment fee: a free product pays its provider nothing.
    const fees = price === 0n ? 0n : ceilDiv(revenue * feeBasis, 10_000n) + paying * feeFixed;
    const ai = aiNano(people);
    const total = ai + other + fees;
    return { paying, revenue, fees, ai, total, margin: revenue - total };
  };

  const rows = SCALES.map((people): EconomicsRow => {
    const r = at(people);
    return {
      people,
      payingCustomers: Number(r.paying),
      ai: fromNano(r.ai),
      other: fromNano(other),
      fees: fromNano(r.fees),
      total: fromNano(r.total),
      perPerson: fromNano(ceilDiv(r.total, BigInt(people))),
      revenue: fromNano(r.revenue),
      margin: signed(r.margin),
    };
  });

  return { rows, breakEven: breakEven(price, (people) => at(people).margin), notes };
}

/** The smallest audience whose margin is not negative, or null when none up to a billion is. */
function breakEven(price: bigint, margin: (people: number) => bigint): number | null {
  if (price === 0n || margin(MAX_PEOPLE) < 0n) return null;
  let low = 1;
  let high = MAX_PEOPLE;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (margin(mid) >= 0n) high = mid;
    else low = mid + 1;
  }
  return low;
}
