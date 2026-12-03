import { createDatabase } from './client';
import { runMigrations } from './migrate';

/**
 * Test-only: wipes Omniop's tables and migration history, then migrates again unless told not to.
 * Refuses, before connecting, any database whose name does not end in `_test`, so a test run
 * pointed at a development or production database fails loudly instead of erasing it.
 * Extensions such as pgvector are kept: creating them needs a superuser.
 */
export async function resetTestDatabase(
  databaseUrl: string,
  options: { migrate?: boolean } = {},
): Promise<void> {
  assertTestDatabase(databaseUrl);
  const { pool, close } = createDatabase(databaseUrl, { max: 1 });
  try {
    await pool.query('drop schema if exists drizzle cascade');
    const { rows: tables } = await pool.query<{ name: string }>(
      `select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname = 'public'`,
    );
    if (tables.length > 0) {
      await pool.query(`drop table if exists ${tables.map((t) => t.name).join(', ')} cascade`);
    }
    const { rows: types } = await pool.query<{ name: string }>(
      `select format('%I.%I', n.nspname, t.typname) as name
       from pg_type t join pg_namespace n on n.oid = t.typnamespace
       where n.nspname = 'public' and t.typtype = 'e'
         and not exists (select 1 from pg_depend d where d.objid = t.oid and d.deptype = 'e')`,
    );
    if (types.length > 0) {
      await pool.query(`drop type if exists ${types.map((t) => t.name).join(', ')} cascade`);
    }
  } finally {
    await close();
  }

  if (options.migrate !== false) await runMigrations(databaseUrl);
}

/** Throws unless the database's name ends in `_test`. Checked before any connection is made. */
export function assertTestDatabase(databaseUrl: string): void {
  const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  if (!name.endsWith('_test')) {
    throw new Error('refusing to reset a database whose name does not end in _test');
  }
}

/** Test-only: empties the registry tables (sources, models, values, runs, disputes). */
export async function resetRegistryTables(databaseUrl: string): Promise<void> {
  assertTestDatabase(databaseUrl);
  const { pool, close } = createDatabase(databaseUrl, { max: 1 });
  try {
    await pool.query(
      'truncate registry_current, registry_disputes, registry_observations, registry_runs, registry_offerings, registry_providers, registry_sources',
    );
  } finally {
    await close();
  }
}
