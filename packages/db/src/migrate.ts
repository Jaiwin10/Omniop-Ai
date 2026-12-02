import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDatabase } from './client';

/** Serializes concurrent migrators (two deploys, a deploy and a test run) via a session lock. */
const MIGRATION_LOCK = sql`select pg_advisory_lock(hashtext('omniop:migrations'))`;
const MIGRATION_UNLOCK = sql`select pg_advisory_unlock(hashtext('omniop:migrations'))`;

export function defaultMigrationsFolder(): string {
  return fileURLToPath(new URL('../migrations', import.meta.url));
}

/**
 * Applies pending migrations. Idempotent, and safe to run from several processes at once:
 * a single-connection pool holds a PostgreSQL advisory lock for the whole run.
 */
export async function runMigrations(
  databaseUrl: string,
  migrationsFolder: string = defaultMigrationsFolder(),
): Promise<void> {
  const { db, close } = createDatabase(databaseUrl, { max: 1 });
  try {
    await db.execute(MIGRATION_LOCK);
    try {
      await migrate(db, { migrationsFolder });
    } finally {
      await db.execute(MIGRATION_UNLOCK);
    }
  } finally {
    await close();
  }
}
