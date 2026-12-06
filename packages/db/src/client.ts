import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

export type DatabaseHandle = {
  db: Database;
  pool: pg.Pool;
  close(): Promise<void>;
};

export type DatabaseOptions = {
  /** Maximum pool size (default 10). */
  max?: number;
  /**
   * Called when an idle pooled connection errors (e.g. the server restarts). Without a listener
   * node-postgres would crash the process; callers should log. Readiness checks surface outages.
   */
  onPoolError?: (error: Error) => void;
  /** Give up acquiring a new connection after this many ms. Unset waits indefinitely. */
  connectionTimeoutMs?: number;
  /**
   * PostgreSQL cancels any single statement running longer than this (server-side
   * `statement_timeout`), which frees the pooled connection. Unset means no limit: migrations and
   * test resets wait on advisory locks and must not be cut short.
   */
  statementTimeoutMs?: number;
  /** PostgreSQL ends a session left idle inside an open transaction for this long. */
  idleInTransactionTimeoutMs?: number;
};

export function createDatabase(databaseUrl: string, options: DatabaseOptions = {}): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: options.max ?? 10,
    ...(options.connectionTimeoutMs !== undefined
      ? { connectionTimeoutMillis: options.connectionTimeoutMs }
      : {}),
    ...(options.statementTimeoutMs !== undefined
      ? { statement_timeout: options.statementTimeoutMs }
      : {}),
    ...(options.idleInTransactionTimeoutMs !== undefined
      ? { idle_in_transaction_session_timeout: options.idleInTransactionTimeoutMs }
      : {}),
  });
  pool.on('error', options.onPoolError ?? (() => {}));
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}
