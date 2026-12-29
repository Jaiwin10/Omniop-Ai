import type { Assumption, ProofRun } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { atScale, timesMore, volumeOf } from './scale';

const people = (value: string, origin: Assumption['origin'] = 'stated'): Assumption => ({
  id: 'monthlyUsers',
  label: 'People per month',
  value,
  origin,
});
const uses = (value: string, origin: Assumption['origin'] = 'answered'): Assumption => ({
  id: 'requestsPerUserPerMonth',
  label: 'Uses per person per month',
  value,
  origin,
});

describe('volumeOf', () => {
  it('multiplies people by uses and says when either was assumed', () => {
    expect(volumeOf([people('2000'), uses('15')])).toEqual({
      calls: 30000,
      people: 2000,
      uses: 15,
      assumed: false,
    });
    expect(volumeOf([people('1000', 'assumed'), uses('20')])?.assumed).toBe(true);
  });

  it('gives nothing when a figure is missing or not a whole number', () => {
    expect(volumeOf([people('1000')])).toBeNull();
    expect(volumeOf([people('lots'), uses('20')])).toBeNull();
    expect(volumeOf([people('0'), uses('20')])).toBeNull();
  });
});

const result = (modelKey: string, status: string, costUsd: string) => ({
  id: crypto.randomUUID(),
  caseId: 'a',
  providerId: 'openai',
  modelKey,
  status,
  output: null,
  autoPass: null,
  reason: '',
  humanPass: null,
  latencyMs: null,
  inputTokens: 0,
  outputTokens: 0,
  costUsd,
  attempts: 1,
  errorKind: null,
});
const summary = (modelKey: string, cases: number, passed: number) => ({
  providerId: 'openai',
  modelKey,
  displayName: modelKey,
  cases,
  passed,
  failed: cases - passed,
  needsReview: 0,
  errors: 0,
  retries: 0,
  medianLatencyMs: null,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: '0.000000000',
  costPerSuccessUsd: null,
});

describe('atScale', () => {
  it('carries the measured average call and error rate to a month, exactly', () => {
    const run = {
      results: [
        result('big', 'done', '0.000400000'),
        result('big', 'done', '0.000500000'),
        result('big', 'failed', '0.000000001'),
        result('small', 'done', '0.000010000'),
        result('small', 'skipped', '0.000000000'),
        result('none', 'skipped', '0.000000000'),
      ],
      summary: [summary('big', 3, 3), summary('small', 2, 1), summary('none', 1, 0)],
    } as unknown as ProofRun;
    const [big, small, ...rest] = atScale(run, 30000);
    // (0.0004 + 0.0005 + 0.000000001) / 3, rounded up, × 30,000.
    expect(big?.perCallUsd).toBe('0.000300001');
    expect(big?.monthlyUsd).toBe('9.000030000');
    expect(big?.wrongPerMonth).toBe(0);
    // One call made and answered correctly; the example that was never run is not a wrong answer.
    expect(small?.monthlyUsd).toBe('0.300000000');
    expect(small?.wrongPerMonth).toBe(0);
    expect(rest).toEqual([]);
  });

  it('a run stopped early counts only the answers it got, errors included', () => {
    const run = {
      results: [
        result('m', 'done', '0.000100000'),
        result('m', 'done', '0.000100000'),
        result('m', 'done', '0.000100000'),
        result('m', 'failed', '0.000000000'),
        ...Array.from({ length: 6 }, () => result('m', 'skipped', '0.000000000')),
      ],
      summary: [summary('m', 10, 2)],
    } as unknown as ProofRun;
    // Two of four calls were not correct: one wrong, one error.
    expect(atScale(run, 10000)[0]?.wrongPerMonth).toBe(5000);
  });
});

describe('timesMore', () => {
  it('rounds a clear difference and ignores a small one', () => {
    expect(timesMore('9.000000000', '0.300000000')).toBe(30);
    expect(timesMore('1.200000000', '1.000000000')).toBeNull();
    expect(timesMore('1.000000000', '0.000000000')).toBeNull();
  });
});
