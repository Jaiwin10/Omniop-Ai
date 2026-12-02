import type { CheckResult, ReadinessResponse } from '@omniop/contracts';
import { checkDatabase, checkVectorExtension, type Queryable } from '@omniop/db';

export type ReadinessCheck = () => Promise<CheckResult>;

/**
 * Runs all checks in parallel. Each check is bounded by `timeoutMs`; a rejection or timeout
 * becomes a `fail` result with a generic detail, so internal error text never reaches clients.
 */
export async function runReadiness(
  checks: Record<string, ReadinessCheck>,
  timeoutMs: number,
): Promise<ReadinessResponse> {
  const entries = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => [name, await bounded(check, timeoutMs)]),
  );
  const results: Record<string, CheckResult> = Object.fromEntries(entries);
  const ready = Object.values(results).every((result) => result.status === 'pass');
  return { status: ready ? 'ready' : 'not_ready', checks: results };
}

async function bounded(check: ReadinessCheck, timeoutMs: number): Promise<CheckResult> {
  const start = performance.now();
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<CheckResult>((resolve) => {
    timer = setTimeout(
      () => resolve({ status: 'fail', latencyMs: timeoutMs, detail: 'timed out' }),
      timeoutMs,
    );
  });
  const attempt = Promise.resolve()
    .then(check)
    .catch(
      (): CheckResult => ({
        status: 'fail',
        latencyMs: Math.round(performance.now() - start),
        detail: 'check failed',
      }),
    );
  try {
    return await Promise.race([attempt, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/** The production readiness checks: database connectivity and the pgvector extension. */
export function databaseReadinessChecks(client: Queryable): Record<string, ReadinessCheck> {
  return {
    database: () => checkDatabase(client),
    vectorExtension: () => checkVectorExtension(client),
  };
}
