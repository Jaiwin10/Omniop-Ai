import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from './testing/harness';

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
});
