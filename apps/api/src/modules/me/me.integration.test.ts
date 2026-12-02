import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, insertInvite, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('profile and privacy (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  async function newMember() {
    const h = await createHarness(database);
    const email = uniqueEmail('member');
    await insertInvite(database, email);
    return { h, email, cookie: await h.signInAs(email) };
  }

  it('describes a new member, with learning from usage off by default', async () => {
    const { h, email, cookie } = await newMember();
    const me = await h.get('/v1/me', cookie);
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      user: { email },
      workspace: { name: 'Personal' },
      isAdmin: false,
      privacy: { usageLearning: false },
    });
    await h.app.close();
  });

  it('records a consent event only when the choice changes', async () => {
    const { h, cookie } = await newMember();
    for (const usageLearning of [true, true, false]) {
      const response = await h.send('PATCH', '/v1/me/privacy', { usageLearning }, cookie);
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ usageLearning });
    }
    const me = await h.get('/v1/me', cookie);
    expect(me.json().privacy).toEqual({ usageLearning: false });
    const { rows } = await database.pool.query(
      'select granted from consent_events where user_id = $1 order by created_at',
      [me.json().user.id],
    );
    expect(rows).toEqual([{ granted: true }, { granted: false }]);
    await h.app.close();
  });

  it('needs a session, and changes must come from our web origin', async () => {
    const { h, cookie } = await newMember();
    expect((await h.get('/v1/me')).statusCode).toBe(401);
    const crossSite = await h.inject({
      method: 'PATCH',
      url: '/v1/me/privacy',
      headers: { cookie, origin: 'https://evil.example' },
      payload: { usageLearning: true },
    });
    expect(crossSite.statusCode).toBe(403);
    await h.app.close();
  });

  it('says who is viewing, or nobody, without an error either way', async () => {
    const { h, email, cookie } = await newMember();
    const nobody = await h.get('/v1/viewer');
    expect(nobody.statusCode).toBe(200);
    expect(nobody.json()).toEqual({ viewer: null });
    const someone = await h.get('/v1/viewer', cookie);
    expect(someone.statusCode).toBe(200);
    expect(someone.json().viewer).toMatchObject({ user: { email }, isAdmin: false });
    await h.app.close();
  });
});
