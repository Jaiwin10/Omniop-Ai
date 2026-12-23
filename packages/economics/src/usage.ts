import { fromNano, toNano } from '@omniop/spend/money';

const MILLION = 1_000_000n;

/**
 * What a model costs a month for a stated amount of use, at its listed prices: exact, rounded up
 * to a billionth of a dollar. No model is asked anything.
 */
export function usageCost(input: {
  inputPerM: string;
  outputPerM: string;
  people: number;
  usesPerPerson: number;
  tokensIn: number;
  tokensOut: number;
}): { monthlyUsd: string; perUseUsd: string } {
  const perUse =
    BigInt(input.tokensIn) * toNano(input.inputPerM) +
    BigInt(input.tokensOut) * toNano(input.outputPerM);
  const usd = (nanoMillions: bigint) => fromNano((nanoMillions + MILLION - 1n) / MILLION);
  return {
    monthlyUsd: usd(perUse * BigInt(input.people) * BigInt(input.usesPerPerson)),
    perUseUsd: usd(perUse),
  };
}
