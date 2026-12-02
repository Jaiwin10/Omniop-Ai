import { randomUUID } from 'node:crypto';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, insertInvite, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('waitlist and invites (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('joining twice with different spellings gives the same answer, one entry and one email', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('hopeful');
    const first = await h.send('POST', '/v1/waitlist', {
      email: ` ${email.toUpperCase()}`,
      note: 'A tutoring marketplace',
    });
    const second = await h.send('POST', '/v1/waitlist', { email });
    expect(first.statusCode).toBe(202);
    expect(second.statusCode).toBe(202);
    expect(second.json()).toEqual(first.json());
    const { rows } = await database.pool.query(
      'select email, note from waitlist_entries where email = $1',
      [email],
    );
    expect(rows).toEqual([{ email, note: 'A tutoring marketplace' }]);
    expect(h.mailbox.messagesFor(email).map((message) => message.tag)).toEqual([
      'waitlist-confirmation',
    ]);
    await h.app.close();
  });

  it('a note over 500 characters is refused', async () => {
    const h = await createHarness(database);
    const response = await h.send('POST', '/v1/waitlist', {
      email: uniqueEmail('wordy'),
      note: 'x'.repeat(501),
    });
    expect(response.statusCode).toBe(400);
    await h.app.close();
  });

  it('admin routes need a signed-in admin', async () => {
    const h = await createHarness(database);
    const member = uniqueEmail('member');
    await insertInvite(database, member);
    const memberCookie = await h.signInAs(member);
    const requests: ['GET' | 'POST' | 'DELETE', string, object?][] = [
      ['GET', '/v1/admin/waitlist'],
      ['GET', '/v1/admin/invites'],
      ['POST', '/v1/admin/invites', { email: 'someone@example.test' }],
      ['DELETE', `/v1/admin/invites/${randomUUID()}`],
    ];
    for (const [method, path, payload] of requests) {
      expect((await h.send(method, path, payload)).statusCode, `${method} ${path}`).toBe(401);
      expect((await h.send(method, path, payload, memberCookie)).statusCode, path).toBe(403);
    }
    await h.app.close();
  });

  it('an admin invites someone from the waitlist, who can then sign in', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('waiting');
    await h.send('POST', '/v1/waitlist', { email });

    const created = await h.send('POST', '/v1/admin/invites', { email }, admin);
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ email, status: 'pending', emailSent: true });
    const [inviteMail] = h.mailbox.messagesFor(email);
    expect(inviteMail?.tag).toBe('invite');
    expect(inviteMail?.text).toContain(
      `${h.env.webOrigin}/sign-in?email=${encodeURIComponent(email)}`,
    );
    const waitlist = await h.get('/v1/admin/waitlist', admin);
    const entry = waitlist
      .json()
      .entries.find((candidate: { email: string }) => candidate.email === email);
    expect(entry?.invitedAt).not.toBeNull();
    await expect(h.signInAs(email)).resolves.toMatch(/session_token=/);
    await h.app.close();
  });

  it('inviting the same email again returns the same invite and sends it again', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('twice');
    const first = await h.send('POST', '/v1/admin/invites', { email }, admin);
    const second = await h.send('POST', '/v1/admin/invites', { email: email.toUpperCase() }, admin);
    expect(second.statusCode).toBe(200);
    expect(second.json().id).toBe(first.json().id);
    const invites = h.mailbox.messagesFor(email).filter((message) => message.tag === 'invite');
    expect(invites).toHaveLength(2);
    await h.app.close();
  });

  it('an expired invite is renewed rather than duplicated', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('lapsed');
    await insertInvite(database, email, { expires: "now() - interval '1 day'" });
    const renewed = await h.send('POST', '/v1/admin/invites', { email }, admin);
    expect(renewed.statusCode).toBe(200);
    expect(renewed.json().status).toBe('pending');
    expect(new Date(renewed.json().expiresAt).getTime()).toBeGreaterThan(Date.now());
    const { rows } = await database.pool.query(
      'select count(*)::int as n from invites where email = $1',
      [email],
    );
    expect(rows[0].n).toBe(1);
    await h.app.close();
  });

  it('revoking a pending invite stops it working', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('withdrawn');
    const created = await h.send('POST', '/v1/admin/invites', { email }, admin);
    const revoked = await h.send(
      'DELETE',
      `/v1/admin/invites/${created.json().id}`,
      undefined,
      admin,
    );
    expect(revoked.statusCode).toBe(204);
    await h.sendCode(email);
    expect(h.mailbox.messagesFor(email).some((message) => message.tag === 'sign-in-code')).toBe(
      false,
    );
    const list = await h.get('/v1/admin/invites', admin);
    const invite = list
      .json()
      .invites.find((candidate: { id: string }) => candidate.id === created.json().id);
    expect(invite?.status).toBe('revoked');
    await h.app.close();
  });

  it('a used invite cannot be revoked, and an unknown one is not found', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('settled');
    const created = await h.send('POST', '/v1/admin/invites', { email }, admin);
    await h.signInAs(email);
    const used = await h.send('DELETE', `/v1/admin/invites/${created.json().id}`, undefined, admin);
    expect(used.statusCode).toBe(409);
    expect(used.json().error.code).toBe('invite_already_used');
    const unknown = await h.send('DELETE', `/v1/admin/invites/${randomUUID()}`, undefined, admin);
    expect(unknown.statusCode).toBe(404);
    await h.app.close();
  });
});
