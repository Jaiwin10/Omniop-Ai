import { loadServerEnv } from '@omniop/config';
import { createDatabase, runMigrations } from '@omniop/db';
import { createDevMailbox } from '@omniop/mail';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app';
import { databaseReadinessChecks } from './readiness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('api readiness against PostgreSQL (requires DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 2 });

  beforeAll(async () => {
    await runMigrations(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('reports ready with real database checks', async () => {
    const app = await buildApp({
      env: { ...loadServerEnv({ DATABASE_URL: url }), nodeEnv: 'test' },
      version: '0.0.0-test',
      readinessChecks: databaseReadinessChecks(database.pool),
      db: database.db,
      mailer: createDevMailbox(),
    });
    const response = await app.inject({ method: 'GET', url: '/v1/health/ready' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: 'ready',
      checks: { database: { status: 'pass' }, vectorExtension: { status: 'pass' } },
    });
    await app.close();
  });
});
