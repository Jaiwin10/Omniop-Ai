import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, insertInvite, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('workspace drafts (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  async function member(h: Awaited<ReturnType<typeof createHarness>>, name: string) {
    const email = uniqueEmail(name);
    await insertInvite(database, email);
    return h.signInAs(email);
  }

  it("keeps each person's draft in their own workspace", async () => {
    const h = await createHarness(database);
    const ana = await member(h, 'ana');
    const ben = await member(h, 'ben');

    const saved = await h.send('PUT', '/v1/drafts/welcome', { text: "Ana's secret idea" }, ana);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ key: 'welcome', text: "Ana's secret idea" });

    const benFirst = await h.get('/v1/drafts/welcome', ben);
    expect(benFirst.json()).toEqual({ key: 'welcome', text: '', updatedAt: null });
    await h.send('PUT', '/v1/drafts/welcome', { text: "Ben's idea" }, ben);

    const anaWorkspace = (await h.get('/v1/me', ana)).json().workspace.id;
    const benAgain = await h.get(`/v1/drafts/welcome?workspaceId=${anaWorkspace}`, ben);
    expect(benAgain.json().text).toBe("Ben's idea");
    expect(benAgain.body).not.toContain('Ana');
    const anaAgain = await h.get('/v1/drafts/welcome', ana);
    expect(anaAgain.json().text).toBe("Ana's secret idea");
    expect(anaAgain.body).not.toContain('Ben');
    await h.app.close();
  });

  it('refuses signed-out readers, other sites, oversized text and odd keys', async () => {
    const h = await createHarness(database);
    const ana = await member(h, 'careful');
    expect((await h.get('/v1/drafts/welcome')).statusCode).toBe(401);
    const crossSite = await h.inject({
      method: 'PUT',
      url: '/v1/drafts/welcome',
      headers: { cookie: ana, origin: 'https://evil.example' },
      payload: { text: 'x' },
    });
    expect(crossSite.statusCode).toBe(403);
    expect(
      (await h.send('PUT', '/v1/drafts/welcome', { text: 'x'.repeat(20_001) }, ana)).statusCode,
    ).toBe(400);
    for (const key of ['..%2Fx', 'Welcome', 'a'.repeat(41)]) {
      expect((await h.get(`/v1/drafts/${key}`, ana)).statusCode, key).toBe(400);
    }
    await h.app.close();
  });
});
