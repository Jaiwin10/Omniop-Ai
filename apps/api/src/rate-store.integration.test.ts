import type { ServerEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPgRateCounter } from './plugins/rate-store';
import { ADMIN, createHarness, insertInvite, uniqueEmail } from './testing/harness';

const databaseUrl = process.env.DATABASE_URL;

// KI-13, KI-21: counters in PostgreSQL are one limit across API instances.
describe.skipIf(!databaseUrl)('shared rate limits (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 6 });
  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  /** Two API instances that share the database, as in a scaled deployment. */
  async function twoInstances(env: Partial<ServerEnv>) {
    const a = await createHarness(database, {
      env,
      rateCounter: createPgRateCounter(database.pool),
    });
    const b = await createHarness(database, {
      env,
      rateCounter: createPgRateCounter(database.pool),
    });
    return { a, b, close: async () => Promise.all([a.app.close(), b.app.close()]) };
  }

  it('counts a person across instances against one general limit', async () => {
    const { a, b, close } = await twoInstances({ rateLimitMax: 5 });
    const cookie = await a.signInAs(ADMIN);
    for (let i = 0; i < 3; i++) expect((await a.get('/v1/me', cookie)).statusCode).toBe(200);
    for (let i = 0; i < 2; i++) expect((await b.get('/v1/me', cookie)).statusCode).toBe(200);
    const limited = await a.get('/v1/me', cookie);
    expect(limited.statusCode).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect((await b.get('/v1/me', cookie)).statusCode).toBe(429);
    await close();
  });

  it('keeps route limits separate from the general limit and shares them too', async () => {
    const { a, b, close } = await twoInstances({ rateLimitMax: 1000 });
    const join = (h: typeof a, i: number) =>
      h.inject({
        method: 'POST',
        url: '/v1/waitlist',
        headers: { origin: 'http://localhost:3000', 'x-forwarded-for': '198.51.100.7' },
        payload: { email: `wait-${i}-${Date.now()}@example.com` },
      });
    // The waitlist allows five a minute per client.
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await join(i % 2 ? b : a, i)).statusCode);
    expect(codes.slice(0, 5).every((code) => code !== 429)).toBe(true);
    expect(codes[5]).toBe(429);
    await close();
  });

  it('shares the sign-in code limit (three a minute) across instances', async () => {
    const { a, b, close } = await twoInstances({});
    const email = uniqueEmail('codes');
    await insertInvite(database, email);
    const ask = (h: typeof a) =>
      h.inject({
        method: 'POST',
        url: '/v1/auth/email-otp/send-verification-otp',
        headers: { origin: 'http://localhost:3000', 'x-forwarded-for': '198.51.100.9' },
        payload: { email, type: 'sign-in' },
      });
    expect((await ask(a)).statusCode).toBe(200);
    expect((await ask(b)).statusCode).toBe(200);
    expect((await ask(a)).statusCode).toBe(200);
    expect((await ask(b)).statusCode).toBe(429);
    await close();
  });

  it('starts a fresh window once the old one ends and prunes nothing still live', async () => {
    const counter = createPgRateCounter(database.pool);
    const key = `test:${Date.now()}`;
    expect(await counter.hit(key, 200)).toMatchObject({ count: 1 });
    expect(await counter.hit(key, 200)).toMatchObject({ count: 2 });
    await new Promise((resolve) => setTimeout(resolve, 250));
    const fresh = await counter.hit(key, 200);
    expect(fresh.count).toBe(1);
    expect(fresh.ttlMs).toBeGreaterThan(0);
    expect(fresh.ttlMs).toBeLessThanOrEqual(200);
  });

  it('is exact under concurrent requests', async () => {
    const counter = createPgRateCounter(database.pool);
    const key = `race:${Date.now()}`;
    const hits = await Promise.all(Array.from({ length: 20 }, () => counter.hit(key, 60_000)));
    expect(hits.map((hit) => hit.count).sort((x, y) => x - y)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
  });

  it('stores no raw session token', async () => {
    const { a, close } = await twoInstances({});
    const cookie = await a.signInAs(ADMIN);
    await a.get('/v1/me', cookie);
    const token = decodeURIComponent(cookie.split('=')[1] ?? '').split('.')[0] ?? '';
    const { rows } = await database.pool.query<{ key: string }>('select key from rate_limits');
    expect(token.length).toBeGreaterThan(10);
    expect(rows.some((row) => row.key.includes(token))).toBe(false);
    await close();
  });
});
