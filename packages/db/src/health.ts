import type { CheckResult } from '@omniop/contracts';

/** Anything that can run a SQL string, e.g. a pg.Pool or pg.Client. */
export type Queryable = { query(sql: string): Promise<{ rows: unknown[] }> };

const elapsedSince = (start: number) => Math.round(performance.now() - start);

export async function checkDatabase(client: Queryable): Promise<CheckResult> {
  const start = performance.now();
  try {
    await client.query('select 1');
    return { status: 'pass', latencyMs: elapsedSince(start) };
  } catch {
    return { status: 'fail', latencyMs: elapsedSince(start), detail: 'query failed' };
  }
}

/** Passes with the installed pgvector version as `detail`. */
export async function checkVectorExtension(client: Queryable): Promise<CheckResult> {
  const start = performance.now();
  try {
    const { rows } = await client.query(
      "select extversion from pg_extension where extname = 'vector'",
    );
    const version = (rows[0] as { extversion?: unknown } | undefined)?.extversion;
    if (typeof version !== 'string') {
      return { status: 'fail', latencyMs: elapsedSince(start), detail: 'pgvector not installed' };
    }
    return { status: 'pass', latencyMs: elapsedSince(start), detail: version };
  } catch {
    return { status: 'fail', latencyMs: elapsedSince(start), detail: 'query failed' };
  }
}
