import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { latestRates, refreshRates, saveRates } from './fx';

const databaseUrl = process.env.DATABASE_URL;
const now = new Date('2026-12-12T03:17:00Z');
const day = (date: string, inr: string) =>
  `<Cube time='${date}'><Cube currency='USD' rate='1.0820'/><Cube currency='JPY' rate='160.1'/><Cube currency='INR' rate='${inr}'/></Cube>`;

describe.skipIf(!databaseUrl)('exchange rates (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 2 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('knows no rate before any were saved', async () => {
    expect(await latestRates(database.db)).toBeNull();
  });

  it('saves budget currencies only, gives the newest day, and never rewrites a day', async () => {
    const fake = (xml: string) => (async () => new Response(xml)) as unknown as typeof fetch;
    expect(await refreshRates(database.db, now, fake(day('2026-12-10', '99.5')))).toEqual({
      status: 'saved',
      date: '2026-12-10',
    });
    await refreshRates(database.db, now, fake(day('2026-12-11', '100.004')));
    await refreshRates(database.db, now, fake(day('2026-12-11', '1')));
    expect(await latestRates(database.db)).toEqual({
      date: '2026-12-11',
      perEur: { EUR: '1', USD: '1.082', INR: '100.004' },
      source: 'European Central Bank euro reference rates',
    });
    expect(await saveRates(database.db, { date: '2026-12-11', perEur: { JPY: '160' } }, now)).toBe(
      0,
    );
  });

  it('reports a failed download and keeps the saved rates', async () => {
    const down = (async () => new Response('busy', { status: 503 })) as unknown as typeof fetch;
    expect(await refreshRates(database.db, now, down)).toEqual({ status: 'failed' });
    expect((await latestRates(database.db))?.date).toBe('2026-12-11');
  });
});
