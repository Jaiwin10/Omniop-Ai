import type { ProofRun } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { verdictOf } from './verdict';

type Summary = ProofRun['summary'][number];
const summary = (
  displayName: string,
  passed: number,
  perSuccess: string | null,
  extra: Partial<Summary> = {},
): Summary => ({
  providerId: 'google',
  modelKey: displayName.toLowerCase(),
  displayName,
  cases: 5,
  passed,
  failed: 5 - passed,
  needsReview: 0,
  errors: 0,
  retries: 0,
  medianLatencyMs: 900,
  inputTokens: 100,
  outputTokens: 50,
  costUsd: '0.000100000',
  costPerSuccessUsd: perSuccess,
  ...extra,
});
const run = (rows: Summary[], finished = true) =>
  ({
    finishedAt: finished ? '2026-12-15T06:00:00.000Z' : null,
    summary: rows,
  }) as unknown as ProofRun;

describe('the plain verdict of a ProofLab run', () => {
  it('waits until the run has finished', () => {
    expect(verdictOf(run([summary('Flash', 5, '0.000020000')], false))).toBeNull();
  });

  it('picks the most correct answers, then the lowest cost per correct answer', () => {
    const verdict = verdictOf(
      run([
        summary('Pro', 5, '0.000400000'),
        summary('Flash', 5, '0.000020000'),
        summary('Lite', 3, '0.000010000'),
      ]),
    );
    expect(verdict).toMatchObject({
      kind: 'best',
      best: { displayName: 'Flash' },
      cheaper: { displayName: 'Lite' },
    });
  });

  it('names no cheaper model when the best one is also the cheapest', () => {
    expect(
      verdictOf(run([summary('Flash', 5, '0.000020000'), summary('Pro', 4, '0.000500000')])),
    ).toMatchObject({ kind: 'best', best: { displayName: 'Flash' }, cheaper: null });
  });

  it('asks for the waiting reviews first, since they could change the answer', () => {
    expect(
      verdictOf(
        run([summary('Flash', 3, '0.000020000', { needsReview: 2 }), summary('Pro', 5, '0.0004')]),
      ),
    ).toEqual({ kind: 'review', count: 2 });
  });

  it('says so plainly when no model got anything right', () => {
    expect(verdictOf(run([summary('Flash', 0, null), summary('Pro', 0, null)]))).toEqual({
      kind: 'none',
    });
  });
});
