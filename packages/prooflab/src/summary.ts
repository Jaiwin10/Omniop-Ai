import type { ProofModel, ProofModelSummary, ProofResult } from '@omniop/contracts';
import { fromNano, toNano } from '@omniop/spend/money';

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] ?? null)
    : Math.round(((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2);
}

/** Per model: what passed (a person's verdict wins), what it cost, and the cost per success. */
export function summarize(models: ProofModel[], results: ProofResult[]): ProofModelSummary[] {
  return models.map((model) => {
    const mine = results.filter(
      (r) => r.providerId === model.providerId && r.modelKey === model.modelKey,
    );
    const answered = mine.filter((r) => r.status === 'done');
    const verdict = (r: ProofResult) => r.humanPass ?? r.autoPass;
    const passed = answered.filter((r) => verdict(r) === true).length;
    const cost = mine.reduce((sum, r) => sum + toNano(r.costUsd), 0n);
    return {
      providerId: model.providerId,
      modelKey: model.modelKey,
      displayName: model.displayName,
      cases: mine.length,
      passed,
      failed: answered.filter((r) => verdict(r) === false).length,
      needsReview: answered.filter((r) => verdict(r) === null).length,
      errors: mine.filter((r) => r.status === 'failed').length,
      retries: mine.reduce((sum, r) => sum + Math.max(0, r.attempts - 1), 0),
      medianLatencyMs: median(answered.flatMap((r) => (r.latencyMs === null ? [] : [r.latencyMs]))),
      inputTokens: mine.reduce((sum, r) => sum + r.inputTokens, 0),
      outputTokens: mine.reduce((sum, r) => sum + r.outputTokens, 0),
      costUsd: fromNano(cost),
      costPerSuccessUsd: passed > 0 ? fromNano(ceilDiv(cost, BigInt(passed))) : null,
    };
  });
}
