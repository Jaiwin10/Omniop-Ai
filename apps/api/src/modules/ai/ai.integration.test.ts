import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;
const MODEL = { provider: 'google', model: 'test-chat-model' };

describe.skipIf(!databaseUrl)('admin AI spend (requires a *_test DATABASE_URL)', () => {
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
          modelKey: MODEL.model,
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

  it('only admins see spend or pause AI', async () => {
    const h = await createHarness(database, { env: { aiChatModel: MODEL } });
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('member');
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const member = await h.signInAs(email);
    expect((await h.get('/v1/admin/ai/spend', member)).statusCode).toBe(403);
    expect((await h.send('PUT', '/v1/admin/ai/pause', { paused: true }, member)).statusCode).toBe(
      403,
    );
    expect((await h.get('/v1/admin/ai/spend')).statusCode).toBe(401);
    await h.app.close();
  });

  it('reports the month from the ledger', async () => {
    const h = await createHarness(database, { env: { aiChatModel: MODEL } });
    const admin = await h.signInAs(ADMIN);
    const conversation = (
      await h.send('POST', '/v1/chat/conversations', { text: 'Hi' }, admin)
    ).json();
    await h.send(
      'POST',
      `/v1/chat/conversations/${conversation.id}/messages`,
      { text: 'Hi' },
      admin,
    );
    const summary = (await h.get('/v1/admin/ai/spend', admin)).json();
    expect(summary).toMatchObject({
      capUsd: '10.000000000',
      reservedUsd: '0.000000000',
      paused: false,
      byModel: [{ model: 'google/test-chat-model', calls: 1 }],
    });
    expect(Number(summary.spentUsd)).toBeGreaterThan(0);
    expect(summary.month).toMatch(/^\d{4}-\d{2}$/);
    await h.app.close();
  });

  it('pausing stops chat at once, and unpausing restores it', async () => {
    const h = await createHarness(database, { env: { aiChatModel: MODEL } });
    const admin = await h.signInAs(ADMIN);
    const conversation = (
      await h.send('POST', '/v1/chat/conversations', { text: 'x' }, admin)
    ).json();
    const say = () =>
      h.send('POST', `/v1/chat/conversations/${conversation.id}/messages`, { text: 'x' }, admin);
    expect((await h.send('PUT', '/v1/admin/ai/pause', { paused: true }, admin)).json()).toEqual({
      paused: true,
    });
    const refused = await say();
    expect([refused.statusCode, refused.json().error.code]).toEqual([503, 'ai_paused']);
    expect((await h.get('/v1/admin/ai/spend', admin)).json().paused).toBe(true);
    await h.send('PUT', '/v1/admin/ai/pause', { paused: false }, admin);
    expect((await say()).statusCode).toBe(200);
    await h.app.close();
  });
});
