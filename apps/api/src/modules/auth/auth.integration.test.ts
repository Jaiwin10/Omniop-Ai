import { loadServerEnv, type ServerEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createDevMailbox, createDisabledMailer, type Mailer } from '@omniop/mail';
import { createLogger, type Logger } from '@omniop/observability';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../app';
import { registrationHooks } from './auth';

const databaseUrl = process.env.DATABASE_URL;
const WEB_ORIGIN = 'http://localhost:3000';
const ADMIN = 'admin@omniop.test';
let counter = 0;
let clientCounter = 0;
const uniqueEmail = (name: string) => `${name}-${Date.now()}-${++counter}@example.test`;

describe.skipIf(!databaseUrl)('sign-in (requires DATABASE_URL of a *_test database)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const env: ServerEnv = {
    ...loadServerEnv({ DATABASE_URL: url, NODE_ENV: 'test', ADMIN_EMAILS: ADMIN }),
    webOrigin: WEB_ORIGIN,
  };

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  async function makeApp(
    options: { mailer?: Mailer; env?: Partial<ServerEnv>; logger?: Logger } = {},
  ) {
    const mailbox = createDevMailbox();
    const app = await buildApp({
      env: { ...env, ...options.env },
      version: '0.0.0-test',
      readinessChecks: {},
      db: database.db,
      mailer: options.mailer ?? mailbox,
      ...(options.logger ? { logger: options.logger } : {}),
    });
    app.get('/test/viewer', { preHandler: app.guards.requireViewer }, async (request) => ({
      ...request.viewer,
    }));
    // Better Auth's rate-limit counters are process-wide and keyed by client address; traffic
    // arrives through the web proxy with X-Forwarded-For, so each test app gets its own address.
    const client = `203.0.113.${++clientCounter}`;
    const inject = (options: {
      method: 'GET' | 'POST';
      url: string;
      headers?: Record<string, string>;
      payload?: object;
    }) => app.inject({ ...options, headers: { 'x-forwarded-for': client, ...options.headers } });
    return { app, mailbox, inject };
  }

  type Context = Pick<Awaited<ReturnType<typeof makeApp>>, 'inject'>;
  const post = (ctx: Context, path: string, payload: unknown, origin = WEB_ORIGIN) =>
    ctx.inject({ method: 'POST', url: path, headers: { origin }, payload: payload as object });
  const sendCode = (ctx: Context, email: string, origin?: string) =>
    post(ctx, '/v1/auth/email-otp/send-verification-otp', { email, type: 'sign-in' }, origin);
  const signIn = (ctx: Context, email: string, otp: string) =>
    post(ctx, '/v1/auth/sign-in/email-otp', { email, otp });
  const codeIn = (text: string | undefined) => text?.match(/\b(\d{6})\b/)?.[1] ?? '';
  const invite = (email: string, expires = "now() + interval '30 days'", revoked = 'null') =>
    database.pool.query(
      `insert into invites (email, expires_at, revoked_at) values ($1, ${expires}, ${revoked})`,
      [email],
    );
  const userCount = async (email: string) =>
    (
      await database.pool.query('select count(*)::int as n from users where email = $1', [
        email.trim().toLowerCase(),
      ])
    ).rows[0].n as number;
  const sessionCookie = (setCookie: string | string[] | undefined) =>
    ([] as string[]).concat(setCookie ?? []).find((cookie) => cookie.includes('session_token'));

  it('an invited person signs in with an emailed code and gets a personal workspace', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const email = uniqueEmail('ana');
    await invite(email);

    expect((await sendCode(ctx, email)).statusCode).toBe(200);
    const [message] = mailbox.messagesFor(email);
    expect(message?.tag).toBe('sign-in-code');

    const signedIn = await signIn(ctx, email, codeIn(message?.text));
    expect(signedIn.statusCode).toBe(200);
    const cookie = sessionCookie(signedIn.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);

    const viewer = await ctx.inject({
      method: 'GET',
      url: '/test/viewer',
      headers: { cookie: cookie?.split(';')[0] ?? '' },
    });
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
    await app.close();
  });

  it('an uninvited email gets the same answer, no code and no account', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const invited = uniqueEmail('invited');
    await invite(invited);
    const stranger = uniqueEmail('stranger');

    const forInvited = await sendCode(ctx, invited);
    const forStranger = await sendCode(ctx, stranger);
    expect(forStranger.statusCode).toBe(forInvited.statusCode);
    expect(forStranger.json()).toEqual(forInvited.json());
    expect(mailbox.messagesFor(stranger)).toEqual([]);
    expect(await userCount(stranger)).toBe(0);
    await app.close();
  });

  it('an admin needs no invite', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    await sendCode(ctx, ADMIN);
    const signedIn = await signIn(ctx, ADMIN, codeIn(mailbox.messagesFor(ADMIN)[0]?.text));
    expect(signedIn.statusCode).toBe(200);
    await app.close();
  });

  it('expired and revoked invites let nobody in, and an invite only admits its own email', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const expired = uniqueEmail('expired');
    const revoked = uniqueEmail('revoked');
    const other = uniqueEmail('other');
    await invite(expired, "now() - interval '1 minute'");
    await invite(revoked, "now() + interval '30 days'", 'now()');
    await invite(uniqueEmail('someone-else'));
    for (const email of [expired, revoked, other]) {
      await sendCode(ctx, email);
      expect(mailbox.messagesFor(email), email).toEqual([]);
      expect(await userCount(email)).toBe(0);
    }
    await app.close();
  });

  it('an invite that expires between the code and the sign-in lets nobody in', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const email = uniqueEmail('late');
    await invite(email);
    await sendCode(ctx, email);
    await database.pool.query(
      "update invites set expires_at = now() - interval '1 minute' where email = $1",
      [email],
    );
    const signedIn = await signIn(ctx, email, codeIn(mailbox.messagesFor(email)[0]?.text));
    expect(signedIn.statusCode).toBe(403);
    expect(signedIn.json()).toMatchObject({ code: 'INVITE_REQUIRED' });
    expect(await userCount(email)).toBe(0);
    await app.close();
  });

  it('three wrong codes burn the code', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const email = uniqueEmail('guesser');
    await invite(email);
    await sendCode(ctx, email);
    const code = codeIn(mailbox.messagesFor(email)[0]?.text);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 3; attempt++) {
      expect((await signIn(ctx, email, wrong)).statusCode).toBeGreaterThanOrEqual(400);
    }
    expect((await signIn(ctx, email, code)).statusCode).toBeGreaterThanOrEqual(400);
    expect(await userCount(email)).toBe(0);
    await app.close();
  });

  it('email variants are one person', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const email = uniqueEmail('variant');
    await invite(email);
    const spelled = `  ${email.toUpperCase()} `;
    for (let round = 0; round < 2; round++) {
      await sendCode(ctx, spelled);
      const signedIn = await signIn(ctx, spelled, codeIn(mailbox.messagesFor(email)[0]?.text));
      expect(signedIn.statusCode).toBe(200);
    }
    expect(await userCount(email)).toBe(1);
    await app.close();
  });

  it('a fourth code request within a minute is refused', async () => {
    const ctx = await makeApp();
    const email = uniqueEmail('eager');
    await invite(email);
    for (let request = 0; request < 3; request++) {
      expect((await sendCode(ctx, email)).statusCode).toBe(200);
    }
    expect((await sendCode(ctx, email)).statusCode).toBe(429);
    await ctx.app.close();
  });

  it('the creation hook refuses an uninvited OAuth sign-up', async () => {
    const hooks = registrationHooks({ db: database.db, env, now: () => new Date() });
    await expect(hooks.before({ email: 'stranger@example.com' })).rejects.toMatchObject({
      body: expect.objectContaining({ code: 'INVITE_REQUIRED' }),
    });
  });

  it('sign-in from another site is refused', async () => {
    const ctx = await makeApp();
    const { app, mailbox } = ctx;
    const email = uniqueEmail('csrf');
    await invite(email);
    const response = await sendCode(ctx, email, 'https://evil.example');
    expect(response.statusCode).toBe(403);
    expect(mailbox.messagesFor(email)).toEqual([]);
    await app.close();
  });

  it('without an email transport, sign-in by code says so', async () => {
    const ctx = await makeApp({ mailer: createDisabledMailer() });
    const { app } = ctx;
    const email = uniqueEmail('nomail');
    await invite(email);
    const response = await sendCode(ctx, email);
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'EMAIL_UNAVAILABLE' });
    const methods = await ctx.inject({ method: 'GET', url: '/v1/sign-in-methods' });
    expect(methods.json()).toEqual({ email: false, google: false, github: false });
    await app.close();
  });

  it('logs never contain the code or the email', async () => {
    const lines: string[] = [];
    const logger = createLogger({
      name: 'api',
      level: 'trace',
      destination: { write: (line: string) => void lines.push(line) },
    });
    const ctx = await makeApp({ logger });
    const { app } = ctx;
    const email = uniqueEmail('quiet');
    await invite(email);
    await sendCode(ctx, email);
    const mailbox = await ctx.inject({
      method: 'GET',
      url: `/v1/dev/mailbox?to=${encodeURIComponent(email)}`,
    });
    const code = codeIn(mailbox.json().messages[0]?.text);
    expect(code).toMatch(/^\d{6}$/);
    expect((await signIn(ctx, email, code)).statusCode).toBe(200);
    await app.close();
    const output = lines.join('');
    expect(output.length).toBeGreaterThan(0);
    expect(output).not.toContain(code);
    expect(output).not.toContain(email);
    expect(output).not.toContain(encodeURIComponent(email));
  });

  it('the development mailbox does not exist in production', async () => {
    const ctx = await makeApp({ env: { nodeEnv: 'production' } });
    const { app } = ctx;
    const response = await ctx.inject({ method: 'GET', url: '/v1/dev/mailbox?to=a@b.test' });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});
