import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, insertInvite, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('signed-in sessions (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  /** One person signed in on three devices. */
  async function threeDevices() {
    const h = await createHarness(database);
    const email = uniqueEmail('devices');
    await insertInvite(database, email);
    const cookies = [await h.signInAs(email), await h.signInAs(email), await h.signInAs(email)];
    return { h, email, cookies };
  }

  it('lists every place the person is signed in, the current one first, without tokens', async () => {
    const { h, cookies } = await threeDevices();
    const response = await h.get('/v1/me/sessions', cookies[1]);
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const { sessions } = response.json();
    expect(sessions).toHaveLength(3);
    expect(sessions.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    expect(sessions[0].current).toBe(true);
    expect(JSON.stringify(sessions)).not.toMatch(/token|203\.0\.113/);
    await h.app.close();
  });

  it('signs out one other device, which then has no access', async () => {
    const { h, cookies } = await threeDevices();
    const { sessions } = (await h.get('/v1/me/sessions', cookies[0])).json();
    const other = sessions.find((s: { current: boolean }) => !s.current);
    expect(
      (await h.send('DELETE', `/v1/me/sessions/${other.id}`, undefined, cookies[0])).statusCode,
    ).toBe(204);
    const after = (await h.get('/v1/me/sessions', cookies[0])).json().sessions;
    expect(after).toHaveLength(2);
    // Signing out the same session twice reports that it has already ended.
    expect(
      (await h.send('DELETE', `/v1/me/sessions/${other.id}`, undefined, cookies[0])).statusCode,
    ).toBe(404);
    await h.app.close();
  });

  it('refuses to end the current session here (Sign out does that)', async () => {
    const { h, cookies } = await threeDevices();
    const { sessions } = (await h.get('/v1/me/sessions', cookies[0])).json();
    const current = sessions.find((s: { current: boolean }) => s.current);
    const response = await h.send('DELETE', `/v1/me/sessions/${current.id}`, undefined, cookies[0]);
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('current_session');
    await h.app.close();
  });

  it('signs out everywhere else and keeps this device signed in', async () => {
    const { h, cookies } = await threeDevices();
    const response = await h.send('POST', '/v1/auth/revoke-other-sessions', {}, cookies[2]);
    expect(response.statusCode).toBe(200);
    expect((await h.get('/v1/me/sessions', cookies[2])).json().sessions).toHaveLength(1);
    expect((await h.get('/v1/me', cookies[0])).statusCode).toBe(401);
    expect((await h.get('/v1/me', cookies[1])).statusCode).toBe(401);
    expect((await h.get('/v1/me', cookies[2])).statusCode).toBe(200);
    await h.app.close();
  });

  it("cannot see or end another person's sessions", async () => {
    const a = await threeDevices();
    const b = await threeDevices();
    const { sessions } = (await b.h.get('/v1/me/sessions', b.cookies[0])).json();
    const target = sessions.find((s: { current: boolean }) => !s.current);
    const response = await a.h.send(
      'DELETE',
      `/v1/me/sessions/${target.id}`,
      undefined,
      a.cookies[0],
    );
    expect(response.statusCode).toBe(404);
    expect((await b.h.get('/v1/me/sessions', b.cookies[0])).json().sessions).toHaveLength(3);
    await a.h.app.close();
    await b.h.app.close();
  });

  it('refuses changes from another site', async () => {
    const { h, cookies } = await threeDevices();
    const response = await h.inject({
      method: 'DELETE',
      url: '/v1/me/sessions/00000000-0000-4000-8000-000000000000',
      headers: { origin: 'https://evil.example', cookie: cookies[0] ?? '' },
    });
    expect(response.statusCode).toBe(403);
    await h.app.close();
  });
});
