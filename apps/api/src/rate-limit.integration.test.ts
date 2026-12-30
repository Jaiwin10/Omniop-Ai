import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail, WEB_ORIGIN } from './testing/harness';

const databaseUrl = process.env.DATABASE_URL;

// KI-39: behind the web proxy every request reaches the API from one address.
describe.skipIf(!databaseUrl)('general rate limit (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('signed-in people each get their own budget, even from one address', async () => {
    const h = await createHarness(database, { env: { rateLimitMax: 300 } });
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('neighbour');
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const other = await h.signInAs(email);
    await h.app.close();

    const limited = await createHarness(database, { env: { rateLimitMax: 5 } });
    for (let i = 0; i < 5; i++) expect((await limited.get('/v1/me', admin)).statusCode).toBe(200);
    expect((await limited.get('/v1/me', admin)).statusCode).toBe(429);
    expect((await limited.get('/v1/me', other)).statusCode).toBe(200);
    await limited.app.close();
  });

  it('anonymous visitors are told apart by the forwarded address only when the proxy is trusted', async () => {
    const ask = (h: Awaited<ReturnType<typeof createHarness>>, address: string) =>
      h.inject({
        method: 'GET',
        url: '/v1/sign-in-methods',
        headers: { 'x-forwarded-for': address },
      });

    const trusted = await createHarness(database, {
      env: { rateLimitMax: 2, trustProxy: ['loopback'] },
    });
    await ask(trusted, '198.51.100.1');
    await ask(trusted, '198.51.100.1');
    expect((await ask(trusted, '198.51.100.1')).statusCode).toBe(429);
    expect((await ask(trusted, '198.51.100.2')).statusCode).toBe(200);
    await trusted.app.close();

    const untrusted = await createHarness(database, {
      env: { rateLimitMax: 2, trustProxy: false },
    });
    await ask(untrusted, '198.51.100.1');
    await ask(untrusted, '198.51.100.2');
    expect((await ask(untrusted, '198.51.100.3')).statusCode).toBe(429);
    await untrusted.app.close();
  });

  // KI-127: on Render every request ends its X-Forwarded-For with the same internal proxies.
  describe('behind a host with several proxies', () => {
    const forwarded = (address: string) => ({
      origin: WEB_ORIGIN,
      'x-forwarded-for': `${address}, 172.71.0.1, 10.0.0.1`,
      'cf-connecting-ip': address,
    });
    const behindRender = { trustProxy: ['loopback'], clientIpHeader: 'cf-connecting-ip' };

    it('visitors have their own general limit', async () => {
      const h = await createHarness(database, { env: { ...behindRender, rateLimitMax: 2 } });
      const ask = (address: string) =>
        h.inject({ method: 'GET', url: '/v1/sign-in-methods', headers: forwarded(address) });
      await ask('198.51.100.11');
      await ask('198.51.100.11');
      expect((await ask('198.51.100.11')).statusCode).toBe(429);
      expect((await ask('198.51.100.12')).statusCode).toBe(200);
      await h.app.close();
    });

    it('visitors have their own sign-in limit, and cannot choose the address it counts', async () => {
      const h = await createHarness(database, { env: behindRender });
      const askCode = (address: string, extra: Record<string, string> = {}) =>
        h.inject({
          method: 'POST',
          url: '/v1/auth/email-otp/send-verification-otp',
          headers: { ...forwarded(address), ...extra },
          payload: { email: uniqueEmail('limit'), type: 'sign-in' },
        });
      for (let i = 0; i < 3; i++) expect((await askCode('198.51.100.21')).statusCode).toBe(200);
      expect((await askCode('198.51.100.21')).statusCode).toBe(429);
      const madeUp = { 'x-omniop-client-address': '198.51.100.99' };
      expect((await askCode('198.51.100.21', madeUp)).statusCode).toBe(429);
      expect((await askCode('198.51.100.22')).statusCode).toBe(200);
      await h.app.close();
    });
  });
});
