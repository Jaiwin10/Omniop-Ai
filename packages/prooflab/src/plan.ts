import type { ProofCase, ProofModel } from '@omniop/contracts';
import { fromNano, inputBound, toNano, worstCaseNano } from '@omniop/spend/money';

/** Caps on every run (plan § Global Constraints). Retries count against `calls`. */
export const LIMITS = {
  cases: 20,
  models: 4,
  calls: 80,
  minutes: 10,
  maxSpendUsd: '20',
  confirmAboveUsd: '0.50',
  confirmAboveCalls: 20,
} as const;

export type PlanProblem =
  | 'too_many_cases'
  | 'too_many_models'
  | 'too_many_calls'
  | 'over_spend_limit';
export type RunPlan = {
  calls: number;
  worstCaseUsd: string;
  needsConfirmation: boolean;
  problems: PlanProblem[];
};

/**
 * What a run could cost at most, before any call: every input byte as a token and every allowed
 * output token, at catalog prices, for each case on each model.
 */
export function planRun(input: {
  instructions: string;
  cases: ProofCase[];
  models: ProofModel[];
  maxOutputTokens: number;
  spendLimitUsd: string;
}): RunPlan {
  const calls = input.cases.length * input.models.length;
  let worst = 0n;
  for (const model of input.models) {
    for (const c of input.cases) {
      const tokens = inputBound(input.instructions || undefined, [{ role: 'user', text: c.input }]);
      worst += worstCaseNano(model, tokens, input.maxOutputTokens);
    }
  }
  const limit = toNano(input.spendLimitUsd);
  const problems: PlanProblem[] = [];
  if (input.cases.length > LIMITS.cases) problems.push('too_many_cases');
  if (input.models.length > LIMITS.models) problems.push('too_many_models');
  if (calls > LIMITS.calls) problems.push('too_many_calls');
  if (worst > limit || limit > toNano(LIMITS.maxSpendUsd)) problems.push('over_spend_limit');
  return {
    calls,
    worstCaseUsd: fromNano(worst),
    needsConfirmation: worst > toNano(LIMITS.confirmAboveUsd) || calls > LIMITS.confirmAboveCalls,
    problems,
  };
}
