// Test-only helpers for integration tests that need signed-in people. Not imported by the server.
import { loadServerEnv, type ServerEnv } from '@omniop/config';
import type { Plans } from '@omniop/contracts';
import type { DatabaseHandle } from '@omniop/db';
import { createDevMailbox, type Mailer } from '@omniop/mail';
import type { Logger } from '@omniop/observability';
import { createFakeProvider, type ModelProvider } from '@omniop/providers';
import { buildApp } from '../app';
import type { ByokFactory } from '../modules/prooflab/keys';
import type { RateCounter } from '../plugins/rate-store';

export const WEB_ORIGIN = 'http://localhost:3000';
export const ADMIN = 'admin@omniop.test';

let emailCounter = 0;
let clientCounter = 0;

export const uniqueEmail = (name: string) => `${name}-${Date.now()}-${++emailCounter}@example.test`;

export function testEnv(databaseUrl: string, overrides: Partial<ServerEnv> = {}): ServerEnv {
  return {
    ...loadServerEnv({ DATABASE_URL: databaseUrl, NODE_ENV: 'test', ADMIN_EMAILS: ADMIN }),
    webOrigin: WEB_ORIGIN,
    // Each harness has its own client address, forwarded as the web proxy does.
    trustProxy: ['loopback'],
    ...overrides,
    // As in configuration: project analysis follows the chat model unless routed elsewhere.
    ...(overrides.aiChatModel && !overrides.aiExtractionModel
      ? { aiExtractionModel: overrides.aiChatModel }
      : {}),
  };
}

type InjectOptions = {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers?: Record<string, string>;
  payload?: object;
};

/** An app with a development mailbox and its own client address (rate limits are per address). */
export async function createHarness(
  database: DatabaseHandle,
  options: {
    env?: Partial<ServerEnv>;
    mailer?: Mailer;
    logger?: Logger;
    now?: () => Date;
    /** Defaults to an instant fake provider; `null` means no provider is configured. */
    provider?: ModelProvider | null;
    /** Adapters for people's own keys; defaults to an instant fake. */
    byokProvider?: ByokFactory;
    /** Plans and their limits (small ones make quotas testable). */
    plans?: Plans;
    /** Shared rate-limit counters, as with RATE_LIMIT_STORE=postgres. */
    rateCounter?: RateCounter;
    /** Resume ProofLab runs whose process went away, as the server does. */
    resumeRunsEveryMs?: number;
  } = {},
) {
  const mailbox = createDevMailbox();
  const env = testEnv(process.env.DATABASE_URL ?? '', options.env);
  const app = await buildApp({
    env,
    version: '0.0.0-test',
    readinessChecks: {},
    db: database.db,
    mailer: options.mailer ?? mailbox,
    ...(options.logger ? { logger: options.logger } : {}),
    ...(options.now ? { now: options.now } : {}),
    provider:
      options.provider === undefined ? createFakeProvider({ delayMs: 0 }) : options.provider,
    byokProvider: options.byokProvider ?? (() => createFakeProvider({ delayMs: 0 })),
    ...(options.plans ? { plans: options.plans } : {}),
    ...(options.rateCounter ? { rateCounter: options.rateCounter } : {}),
    ...(options.resumeRunsEveryMs ? { resumeRunsEveryMs: options.resumeRunsEveryMs } : {}),
  });
  app.get('/test/viewer', { preHandler: app.guards.requireViewer }, async (request) => ({
    ...request.viewer,
  }));
  const client = `203.0.113.${(++clientCounter % 250) + 1}`;
  const inject = (request: InjectOptions) =>
    app.inject({ ...request, headers: { 'x-forwarded-for': client, ...request.headers } });
  /** A mutation from our own web origin, optionally signed in. */
  const send = (method: InjectOptions['method'], url: string, payload?: object, cookie?: string) =>
    inject({
      method,
      url,
      headers: { origin: WEB_ORIGIN, ...(cookie ? { cookie } : {}) },
      ...(payload ? { payload } : {}),
    });
  const get = (url: string, cookie?: string) =>
    inject({ method: 'GET', url, ...(cookie ? { headers: { cookie } } : {}) });
  const sendCode = (email: string, origin = WEB_ORIGIN) =>
    inject({
      method: 'POST',
      url: '/v1/auth/email-otp/send-verification-otp',
      headers: { origin },
      payload: { email, type: 'sign-in' },
    });
  const signIn = (email: string, otp: string) =>
    send('POST', '/v1/auth/sign-in/email-otp', { email, otp });
  const latestCode = (email: string) => codeIn(mailbox.messagesFor(email)[0]?.text);
  /** Signs in (the address must be invited or an admin) and returns the session cookie. */
  async function signInAs(email: string): Promise<string> {
    await sendCode(email);
    const response = await signIn(email, latestCode(email));
    if (response.statusCode !== 200) throw new Error(`sign-in failed: ${response.statusCode}`);
    const cookie = sessionCookie(response.headers['set-cookie']);
    if (!cookie) throw new Error('no session cookie');
    return cookie.split(';')[0] ?? '';
  }
  return { app, env, mailbox, inject, send, get, sendCode, signIn, latestCode, signInAs };
}

export type Harness = Awaited<ReturnType<typeof createHarness>>;

export const codeIn = (text: string | undefined) => text?.match(/\b(\d{6})\b/)?.[1] ?? '';

export const sessionCookie = (setCookie: string | string[] | undefined) =>
  ([] as string[]).concat(setCookie ?? []).find((cookie) => cookie.includes('session_token'));

export function insertInvite(
  database: DatabaseHandle,
  email: string,
  options: { expires?: string; revoked?: string } = {},
) {
  return database.pool.query(
    `insert into invites (email, expires_at, revoked_at)
     values ($1, ${options.expires ?? "now() + interval '30 days'"}, ${options.revoked ?? 'null'})`,
    [email],
  );
}

export async function userCount(database: DatabaseHandle, email: string): Promise<number> {
  const { rows } = await database.pool.query(
    'select count(*)::int as n from users where email = $1',
    [email.trim().toLowerCase()],
  );
  return rows[0].n;
}
