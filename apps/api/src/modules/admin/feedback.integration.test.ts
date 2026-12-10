import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createLogger } from '@omniop/observability';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('feedback (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('saves feedback with its page, keeps it out of logs, and shows it to admins only', async () => {
    const lines: string[] = [];
    const logger = createLogger({
      name: 'api',
      level: 'trace',
      destination: { write: (l: string) => void lines.push(l) },
    });
    const h = await createHarness(database, { logger });
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('critic');
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const cookie = await h.signInAs(email);

    expect((await h.send('POST', '/v1/feedback', { message: '' }, cookie)).statusCode).toBe(400);
    const sent = await h.send(
      'POST',
      '/v1/feedback',
      { message: 'The cost table confused me, wombat.', page: '/projects/abc' },
      cookie,
    );
    expect(sent.statusCode).toBe(201);
    expect((await h.send('POST', '/v1/feedback', { message: 'Anonymous?' })).statusCode).toBe(401);

    expect((await h.get('/v1/admin/feedback', cookie)).statusCode).toBe(403);
    const inbox = (await h.get('/v1/admin/feedback', admin)).json().feedback;
    expect(inbox[0]).toMatchObject({
      email,
      message: 'The cost table confused me, wombat.',
      page: '/projects/abc',
      handledAt: null,
    });
    expect(
      (await h.send('POST', `/v1/admin/feedback/${inbox[0].id}/handled`, {}, admin)).statusCode,
    ).toBe(200);
    expect((await h.get('/v1/admin/feedback', admin)).json().feedback[0].handledAt).not.toBeNull();

    expect((await h.get('/v1/me/export', cookie)).json().feedback).toEqual([
      expect.objectContaining({
        message: 'The cost table confused me, wombat.',
        page: '/projects/abc',
      }),
    ]);
    expect(lines.join('\n')).not.toContain('wombat');

    // Deleting the account deletes their feedback.
    await h.send('DELETE', '/v1/me', { confirmEmail: email }, cookie);
    const { rows } = await database.pool.query(
      "select count(*)::int as n from feedback_notes where message like '%wombat%'",
    );
    expect(rows[0].n).toBe(0);
    await h.app.close();
  });
});
