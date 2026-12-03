import type { ProofModel, ProofResult } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { evaluate, LIMITS, planRun, summarize } from './index';

describe('evaluate', () => {
  it('exact match ignores surrounding whitespace only', () => {
    expect(evaluate({ kind: 'exact', value: 'Paris' }, '  Paris\n').pass).toBe(true);
    expect(evaluate({ kind: 'exact', value: 'Paris' }, 'paris').pass).toBe(false);
  });

  it('contains checks every required phrase and no forbidden one, ignoring case', () => {
    const expected = { kind: 'contains' as const, all: ['refund', '14 days'], none: ['guarantee'] };
    expect(evaluate(expected, 'You can get a Refund within 14 days.').pass).toBe(true);
    const missing = evaluate(expected, 'You can get a refund.');
    expect(missing).toEqual({ pass: false, reason: 'Missing: 14 days' });
    expect(evaluate(expected, 'Refund in 14 days, guarantee!').reason).toBe('Contains: guarantee');
  });

  it('json needs an object with the required fields, alone or in one fenced block', () => {
    const expected = { kind: 'json' as const, required: ['name', 'total'] };
    expect(evaluate(expected, '{"name":"A","total":3}').pass).toBe(true);
    expect(evaluate(expected, '```json\n{"name":"A","total":3}\n```').pass).toBe(true);
    expect(evaluate(expected, '{"name":"A"}')).toEqual({
      pass: false,
      reason: 'Missing field: total',
    });
    expect(evaluate(expected, 'Here it is: {"name":"A","total":3}')).toEqual({
      pass: false,
      reason: 'Not valid JSON',
    });
    expect(evaluate(expected, '[1,2]').reason).toBe('Not a JSON object');
  });

  it('review-only cases wait for a person', () => {
    expect(evaluate({ kind: 'review' }, 'anything')).toEqual({
      pass: null,
      reason: 'Needs your review',
    });
  });
});

const model = (key: string, input: string, output: string): ProofModel => ({
  providerId: 'acme',
  modelKey: key,
  displayName: key,
  inputPerM: input,
  outputPerM: output,
});
const cases = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `case-${i + 1}`,
    input: 'x'.repeat(100),
    expected: { kind: 'exact' as const, value: 'y' },
  }));

describe('planRun', () => {
  it('prices the worst case exactly and asks for confirmation above the thresholds', () => {
    // Each call, as the spend guard bounds it: (8 + 16) + (100 + 16) = 140 input tokens at USD 1
    // per million plus 1,000 output tokens at USD 4 per million = USD 0.00414; two calls.
    const plan = planRun({
      instructions: 'Be brief',
      cases: cases(2),
      models: [model('a', '1', '4')],
      maxOutputTokens: 1000,
      spendLimitUsd: '1',
    });
    expect(plan.calls).toBe(2);
    expect(plan.problems).toEqual([]);
    expect(plan.needsConfirmation).toBe(false);
    expect(plan.worstCaseUsd).toBe('0.008280000');

    const big = planRun({
      instructions: '',
      cases: cases(6),
      models: [
        model('a', '1', '4'),
        model('b', '1', '4'),
        model('c', '1', '4'),
        model('d', '1', '4'),
      ],
      maxOutputTokens: 1000,
      spendLimitUsd: '1',
    });
    expect(big.calls).toBe(24);
    expect(big.needsConfirmation).toBe(true);
  });

  it('refuses runs over the limits before any call', () => {
    const plan = planRun({
      instructions: '',
      cases: cases(LIMITS.cases + 1),
      models: Array.from({ length: LIMITS.models + 1 }, (_, i) => model(`m${i}`, '10', '40')),
      maxOutputTokens: 4000,
      spendLimitUsd: '0.10',
    });
    expect(plan.problems).toEqual([
      'too_many_cases',
      'too_many_models',
      'too_many_calls',
      'over_spend_limit',
    ]);
  });
});

const result = (
  modelKey: string,
  autoPass: boolean | null,
  extra: Partial<ProofResult> = {},
): ProofResult => ({
  id: crypto.randomUUID(),
  caseId: 'c',
  modelKey,
  providerId: 'acme',
  status: 'done',
  output: 'x',
  autoPass,
  reason: '',
  humanPass: null,
  latencyMs: 100,
  inputTokens: 10,
  outputTokens: 5,
  costUsd: '0.010000000',
  attempts: 1,
  errorKind: null,
  ...extra,
});

describe('summarize', () => {
  it('gives cost per successful result, with a person overriding the automatic verdict', () => {
    const [a] = summarize(
      [model('a', '1', '4')],
      [
        result('a', true, { latencyMs: 300 }),
        result('a', false, { latencyMs: 100, humanPass: true }),
        result('a', false, { latencyMs: 200 }),
        result('a', null, {
          status: 'failed',
          errorKind: 'rate_limited',
          costUsd: '0.000000000',
          inputTokens: 0,
          outputTokens: 0,
          attempts: 2,
          latencyMs: null,
          output: null,
        }),
      ],
    );
    expect(a).toMatchObject({
      modelKey: 'a',
      cases: 4,
      passed: 2,
      failed: 1,
      needsReview: 0,
      errors: 1,
      retries: 1,
      medianLatencyMs: 200,
      inputTokens: 30,
      outputTokens: 15,
      costUsd: '0.030000000',
      costPerSuccessUsd: '0.015000000',
    });
  });

  it('a model with no passes has no cost per successful result', () => {
    const [a] = summarize([model('a', '1', '4')], [result('a', false), result('a', null)]);
    expect(a?.costPerSuccessUsd).toBeNull();
    expect(a?.needsReview).toBe(1);
  });
});
