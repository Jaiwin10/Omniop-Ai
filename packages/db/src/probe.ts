import pg from 'pg';

/** What went wrong, in a form safe to log: the driver's code and message, never the address used. */
function describe(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const text = typeof message === 'string' && message ? message.split('\n')[0] : 'unknown error';
  return typeof code === 'string' ? `${text} (${code})` : String(text);
}

/**
 * Can the database be used at all? Resolves to null when it answers, otherwise to the reason.
 * Kept apart from migrations so a start script can tell "the database is away" (paused, out of
 * its free hours, wrong password: wait and keep the site up) from "a migration is broken" (stop).
 */
export async function databaseProblem(
  databaseUrl: string,
  timeoutMs = 15_000,
): Promise<string | null> {
  let client: pg.Client | undefined;
  try {
    client = new pg.Client({
      connectionString: databaseUrl,
      connectionTimeoutMillis: timeoutMs,
      query_timeout: timeoutMs,
    });
    // A connection dropped after the check must not crash the process.
    client.on('error', () => {});
    await client.connect();
    await client.query('select 1');
    return null;
  } catch (error) {
    return describe(error);
  } finally {
    await client?.end().catch(() => {});
  }
}
