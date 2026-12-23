import { createDatabase, exchangeRates } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { ECB_SOURCE, saveRates } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('exchange rates', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('answers without an account: nothing before the first fetch, then the newest day', async () => {
    const h = await createHarness(database);
    await database.db.delete(exchangeRates);
    expect((await h.get('/v1/exchange-rates')).json()).toEqual({ rates: null });

    const day = (date: string, INR: string) =>
      saveRates(
        database.db,
        { date, perEur: { EUR: '1', USD: '1.0820', INR } },
        new Date(`${date}T16:00:00Z`),
      );
    await day('2026-12-10', '99.0000');
    await day('2026-12-11', '100.0040');
    const answer = await h.get('/v1/exchange-rates');
    expect(answer.statusCode).toBe(200);
    // 100.004 INR and 1.082 USD per euro; no pound rate was published, so none is made up.
    expect(answer.json()).toEqual({
      rates: {
        date: '2026-12-11',
        source: ECB_SOURCE,
        perUsd: { USD: '1', EUR: '0.924214', INR: '92.425139' },
      },
    });
    await h.app.close();
  });
});
