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
};

export function createDatabase(databaseUrl: string, options: DatabaseOptions = {}): DatabaseHandle {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: options.max ?? 10 });
  pool.on('error', options.onPoolError ?? (() => {}));
  const db = drizzle(pool, { schema });
  return { db, pool, close: () => pool.end() };
}
