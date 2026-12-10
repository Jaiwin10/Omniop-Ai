import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createDisabledMailer } from '@omniop/mail';
import { createLogger } from '@omniop/observability';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ADMIN,
  codeIn,
  createHarness,
  insertInvite,
  sessionCookie,
  testEnv,
  uniqueEmail,
  userCount,
} from '../../testing/harness';
import { registrationHooks } from './auth';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('sign-in (requires DATABASE_URL of a *_test database)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const invite = (email: string, options?: { expires?: string; revoked?: string }) =>
    insertInvite(database, email, options);
  const users = (email: string) => userCount(database, email);

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('an invited person signs in with an emailed code and gets a personal workspace', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('ana');
    await invite(email);

    expect((await h.sendCode(email)).statusCode).toBe(200);
    const [message] = h.mailbox.messagesFor(email);
    expect(message?.tag).toBe('sign-in-code');

    const signedIn = await h.signIn(email, codeIn(message?.text));
    expect(signedIn.statusCode).toBe(200);
    const cookie = sessionCookie(signedIn.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);

    const viewer = await h.get('/test/viewer', cookie?.split(';')[0]);
    expect(viewer.statusCode).toBe(200);
    expect(viewer.json()).toMatchObject({ email, isAdmin: false });
    const { rows } = await database.pool.query('select kind from workspaces where id = $1', [
      viewer.json().workspaceId,
    ]);
    expect(rows).toEqual([{ kind: 'personal' }]);
    const accepted = await database.pool.query('select accepted_at from invites where email = $1', [
      email,
    ]);
    expect(accepted.rows[0].accepted_at).not.toBeNull();
    await h.app.close();
  });

  it('an uninvited email gets the same answer, no code and no account', async () => {
    const h = await createHarness(database);
    const invited = uniqueEmail('invited');
    await invite(invited);
    const stranger = uniqueEmail('stranger');

    const forInvited = await h.sendCode(invited);
    const forStranger = await h.sendCode(stranger);
    expect(forStranger.statusCode).toBe(forInvited.statusCode);
    expect(forStranger.json()).toEqual(forInvited.json());
    expect(h.mailbox.messagesFor(stranger)).toEqual([]);
    expect(await users(stranger)).toBe(0);
    await h.app.close();
  });

  it('with sign-up open, anyone gets a code and an account, and the methods say so', async () => {
    const h = await createHarness(database, { env: { signupMode: 'open' } });
    const stranger = uniqueEmail('open-signup');
    expect((await h.sendCode(stranger)).statusCode).toBe(200);
    expect(h.mailbox.messagesFor(stranger)).toHaveLength(1);
    expect((await h.signIn(stranger, h.latestCode(stranger))).statusCode).toBe(200);
    expect(await users(stranger)).toBe(1);
    expect((await h.get('/v1/sign-in-methods')).json()).toMatchObject({ signup: 'open' });
    await h.app.close();
  });

  it('invite-only is the default, and the methods say so', async () => {
    const h = await createHarness(database);
    expect((await h.get('/v1/sign-in-methods')).json()).toMatchObject({ signup: 'invite' });
    await h.app.close();
  });

  it('an admin needs no invite', async () => {
    const h = await createHarness(database);
    await h.sendCode(ADMIN);
    expect((await h.signIn(ADMIN, h.latestCode(ADMIN))).statusCode).toBe(200);
    await h.app.close();
  });

  it('expired and revoked invites let nobody in, and an invite only admits its own email', async () => {
    const h = await createHarness(database);
    const expired = uniqueEmail('expired');
    const revoked = uniqueEmail('revoked');
    const other = uniqueEmail('other');
    await invite(expired, { expires: "now() - interval '1 minute'" });
    await invite(revoked, { revoked: 'now()' });
    await invite(uniqueEmail('someone-else'));
    for (const email of [expired, revoked, other]) {
      await h.sendCode(email);
      expect(h.mailbox.messagesFor(email), email).toEqual([]);
      expect(await users(email)).toBe(0);
    }
    await h.app.close();
  });

  it('an invite that expires between the code and the sign-in lets nobody in', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('late');
    await invite(email);
    await h.sendCode(email);
    await database.pool.query(
      "update invites set expires_at = now() - interval '1 minute' where email = $1",
      [email],
    );
    const signedIn = await h.signIn(email, h.latestCode(email));
    expect(signedIn.statusCode).toBe(403);
    expect(signedIn.json()).toMatchObject({ code: 'INVITE_REQUIRED' });
    expect(await users(email)).toBe(0);
    await h.app.close();
  });

  it('three wrong codes burn the code', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('guesser');
    await invite(email);
    await h.sendCode(email);
    const code = h.latestCode(email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 3; attempt++) {
      expect((await h.signIn(email, wrong)).statusCode).toBeGreaterThanOrEqual(400);
    }
    expect((await h.signIn(email, code)).statusCode).toBeGreaterThanOrEqual(400);
    expect(await users(email)).toBe(0);
    await h.app.close();
  });

  it('email variants are one person', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('variant');
    await invite(email);
    const spelled = `  ${email.toUpperCase()} `;
    for (let round = 0; round < 2; round++) {
      await h.sendCode(spelled);
      expect((await h.signIn(spelled, h.latestCode(email))).statusCode).toBe(200);
    }
    expect(await users(email)).toBe(1);
    await h.app.close();
  });

  it('a fourth code request within a minute is refused', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('eager');
    await invite(email);
    for (let request = 0; request < 3; request++) {
      expect((await h.sendCode(email)).statusCode).toBe(200);
    }
    expect((await h.sendCode(email)).statusCode).toBe(429);
    await h.app.close();
  });

  it('the creation hook refuses an uninvited OAuth sign-up', async () => {
    const hooks = registrationHooks({ db: database.db, env: testEnv(url), now: () => new Date() });
    await expect(hooks.before({ email: 'stranger@example.com' })).rejects.toMatchObject({
      body: expect.objectContaining({ code: 'INVITE_REQUIRED' }),
    });
  });

  it('sign-in from another site is refused', async () => {
    const h = await createHarness(database);
    const email = uniqueEmail('csrf');
    await invite(email);
    expect((await h.sendCode(email, 'https://evil.example')).statusCode).toBe(403);
    expect(h.mailbox.messagesFor(email)).toEqual([]);
    await h.app.close();
  });

  it('without an email transport, sign-in by code says so', async () => {
    const h = await createHarness(database, { mailer: createDisabledMailer() });
    const email = uniqueEmail('nomail');
    await invite(email);
    const response = await h.sendCode(email);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'EMAIL_UNAVAILABLE' });
    expect((await h.get('/v1/sign-in-methods')).json()).toEqual({
      email: false,
      google: false,
      github: false,
      signup: 'invite',
    });
    await h.app.close();
  });

  it('logs never contain the code or the email', async () => {
    const lines: string[] = [];
    const logger = createLogger({
      name: 'api',
      level: 'trace',
      destination: { write: (line: string) => void lines.push(line) },
    });
    const h = await createHarness(database, { logger });
    const email = uniqueEmail('quiet');
    await invite(email);
    await h.sendCode(email);
    const mailbox = await h.get(`/v1/dev/mailbox?to=${encodeURIComponent(email)}`);
    const code = codeIn(mailbox.json().messages[0]?.text);
    expect(code).toMatch(/^\d{6}$/);
    expect((await h.signIn(email, code)).statusCode).toBe(200);
    await h.app.close();
    const output = lines.join('');
    expect(output.length).toBeGreaterThan(0);
    expect(output).not.toContain(code);
    expect(output).not.toContain(email);
    expect(output).not.toContain(encodeURIComponent(email));
  });

  it('the development mailbox does not exist in production', async () => {
    const h = await createHarness(database, { env: { nodeEnv: 'production' } });
    expect((await h.get('/v1/dev/mailbox?to=a@b.test')).statusCode).toBe(404);
    await h.app.close();
  });
});
