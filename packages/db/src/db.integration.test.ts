import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createDatabase } from './client';
import { checkDatabase, checkVectorExtension } from './health';
import { defaultMigrationsFolder, runMigrations } from './migrate';
import { databaseProblem } from './probe';
import { resetTestDatabase } from './testing';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)(
  'database integration (requires DATABASE_URL of a *_test database)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 2 });

    afterAll(async () => {
      await database.close();
    });

    it('finds no problem with a database that answers', async () => {
      expect(await databaseProblem(url)).toBeNull();
    });

    it('migrations are idempotent', async () => {
      await runMigrations(url);
      await expect(runMigrations(url)).resolves.toBeUndefined();
    });

    it('concurrent migrations do not conflict', async () => {
      // Start from an unmigrated state so both migrators genuinely race. Dropping only the journal
      // would make the migrators re-run CREATE TABLE statements against existing tables.
      await resetTestDatabase(url, { migrate: false });
      await expect(Promise.all([runMigrations(url), runMigrations(url)])).resolves.toHaveLength(2);
      const journal = JSON.parse(
        await readFile(join(defaultMigrationsFolder(), 'meta', '_journal.json'), 'utf8'),
      ) as { entries: unknown[] };
      const { rows } = await database.pool.query(
        'select count(*)::int as applied from drizzle.__drizzle_migrations',
      );
      expect(rows[0]).toEqual({ applied: journal.entries.length });
    });

    it('vector extension available after migration', async () => {
      const result = await checkVectorExtension(database.pool);
      expect(result.status).toBe('pass');
      expect(result.detail).toMatch(/^\d+\.\d+/);
    });

    it('database check passes', async () => {
      await expect(checkDatabase(database.pool)).resolves.toMatchObject({ status: 'pass' });
    });

    it('cancels a statement that runs past the statement timeout and frees its connection', async () => {
      const limited = createDatabase(url, { max: 1, statementTimeoutMs: 100 });
      try {
        await expect(limited.pool.query('select pg_sleep(2)')).rejects.toMatchObject({
          code: '57014', // query_canceled
        });
        // The only connection in the pool is usable again straight away.
        const { rows } = await limited.pool.query('select 1 as ok');
        expect(rows[0]).toEqual({ ok: 1 });
      } finally {
        await limited.close();
      }
    });

    it('gives up waiting for a connection after the connection timeout', async () => {
      const limited = createDatabase(url, { max: 1, connectionTimeoutMs: 100 });
      const held = await limited.pool.connect();
      try {
        await expect(limited.pool.query('select 1')).rejects.toThrow(/timeout/i);
      } finally {
        held.release();
        await limited.close();
      }
    });
  },
);
