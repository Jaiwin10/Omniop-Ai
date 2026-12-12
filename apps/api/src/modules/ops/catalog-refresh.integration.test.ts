import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;
const TOKEN = 'refresh-token-for-tests-0123456789abcdef';
const PATH = '/v1/internal/catalog-refresh';

describe.skipIf(!databaseUrl)(
  'scheduled catalogue refresh (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 4 });

    beforeAll(async () => {
      await resetTestDatabase(url);
      const source = CATALOG_SOURCES[0];
      if (!source) throw new Error('missing catalog source');
      await applyRun(database.db, {
        source,
        records: [
          {
            providerId: 'google',
            providerName: 'Google',
            modelKey: 'gemini-2.5-flash',
            values: { input_price: '0.30', output_price: '2.50' },
          },
        ],
        skipped: 0,
        ignored: 0,
        contentSha256: 'test',
        now: new Date(),
      });
    });
    afterAll(async () => {
      await database.close();
    });

    const call = async (env: Record<string, unknown>, authorization?: string) => {
      const h = await createHarness(database, { env });
      const response = await h.app.inject({
        method: 'POST',
        url: PATH,
        // As Cloud Scheduler sends it (deploy/cloud-run.sh).
        headers: {
          'content-type': 'application/json',
          ...(authorization ? { authorization } : {}),
        },
        payload: '{}',
      });
      await h.app.close();
      return response;
    };

    it('is switched off without a token', async () => {
      expect((await call({}, `Bearer ${TOKEN}`)).statusCode).toBe(404);
    });

    it('refuses a missing or wrong token', async () => {
      const missing = await call({ catalogRefreshToken: TOKEN });
      expect(missing.statusCode).toBe(401);
      expect(missing.headers['www-authenticate']).toBe('Bearer realm="omniop"');
      const wrong = await call({ catalogRefreshToken: TOKEN }, `Bearer ${TOKEN}x`);
      expect(wrong.statusCode).toBe(401);
    });

    it('leaves a fresh catalogue alone (no download)', async () => {
      const response = await call({ catalogRefreshToken: TOKEN }, `Bearer ${TOKEN}`);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        status: 'fresh',
        lastRefreshedAt: expect.any(String),
      });
    });
  },
);
