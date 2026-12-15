import type { ProofRun } from '@omniop/contracts';

type Summary = ProofRun['summary'][number];

export type Verdict =
  | { kind: 'review'; count: number }
  | { kind: 'none' }
  | { kind: 'best'; best: Summary; cheaper: Summary | null };

/**
 * The plain answer to "which model should I use?", from this run's own measurements only:
 * the model with the most correct answers, and among equals the lowest cost per correct
 * answer. Also names a cheaper model that got fewer right, so the trade-off is visible.
 * Answers still waiting for review come first: until they are marked, any verdict could flip.
 */
export function verdictOf(run: ProofRun): Verdict | null {
  if (run.finishedAt === null || run.summary.length === 0) return null;
  const waiting = run.summary.reduce((n, s) => n + s.needsReview, 0);
  if (waiting > 0) return { kind: 'review', count: waiting };
  const scored = run.summary.filter((s) => s.passed > 0 && s.costPerSuccessUsd !== null);
  if (scored.length === 0) return { kind: 'none' };
  const perSuccess = (s: Summary) => Number(s.costPerSuccessUsd);
  const rate = (s: Summary) => s.passed / s.cases;
  const [best] = [...scored].sort((a, b) => rate(b) - rate(a) || perSuccess(a) - perSuccess(b));
  if (!best) return { kind: 'none' };
  const cheaper =
    [...scored]
      .filter((s) => s !== best && perSuccess(s) < perSuccess(best))
      .sort((a, b) => perSuccess(a) - perSuccess(b))[0] ?? null;
  return { kind: 'best', best, cheaper };
}
