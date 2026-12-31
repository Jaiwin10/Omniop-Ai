import type { ServerEnv } from '@omniop/config';
import { normalizeEmail } from '@omniop/contracts';
import {
  accounts,
  type Database,
  invites,
  sessions,
  userSuspensions,
  users,
  verifications,
} from '@omniop/db';
import { type Mailer, signInCodeEmail } from '@omniop/mail';
import type { Logger } from '@omniop/observability';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { and, eq, isNull } from 'drizzle-orm';
import { betterAuthRateStorage, type RateCounter } from '../../plugins/rate-store';
import { isEligibleToRegister } from './eligibility';
import { createPersonalWorkspace } from './workspace';

/** The browser reaches the API through the web origin's /api proxy; auth lives under it. */
export const AUTH_BASE_PATH = '/api/v1/auth';
export const SIGN_IN_CODE_MINUTES = 5;
const DAY_SECONDS = 60 * 60 * 24;
const SEND_CODE_PATH = '/email-otp/send-verification-otp';
/** Endpoints whose body names an email address; it is normalized before Better Auth sees it. */
const EMAIL_PATHS = new Set([SEND_CODE_PATH, '/sign-in/email-otp']);

export type AuthDeps = {
  db: Database;
  env: ServerEnv;
  mailer: Mailer;
  logger?: Logger;
  now?: () => Date;
  /** Shared counters for sign-in limits; omitted keeps Better Auth's in-memory counters. */
  rateCounter?: RateCounter;
};

/**
 * The invite gate and first-sign-in setup. Every account creation passes through `before`,
 * including Google and GitHub sign-ups, so it is the gate that cannot be bypassed.
 */
/** Whether an admin has suspended this person. */
export async function isSuspended(db: Database, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: userSuspensions.userId })
    .from(userSuspensions)
    .where(eq(userSuspensions.userId, userId));
  return Boolean(row);
}

async function isSuspendedEmail(db: Database, email: string): Promise<boolean> {
  const [row] = await db
    .select({ id: userSuspensions.userId })
    .from(userSuspensions)
    .innerJoin(users, eq(users.id, userSuspensions.userId))
    .where(eq(users.email, email));
  return Boolean(row);
}

export function registrationHooks(deps: { db: Database; env: ServerEnv; now: () => Date }) {
  return {
    async before(user: { email: string }): Promise<void> {
      if (!(await isEligibleToRegister(deps.db, deps.env, user.email, deps.now()))) {
        throw new APIError('FORBIDDEN', {
          code: 'INVITE_REQUIRED',
          message: 'Omniop is invite-only for now.',
        });
      }
    },
    async after(user: { id: string; email: string }): Promise<void> {
      await deps.db.transaction(async (tx) => {
        await createPersonalWorkspace(tx, user.id);
        await tx
          .update(invites)
          .set({ acceptedAt: deps.now(), acceptedBy: user.id })
          .where(
            and(
              eq(invites.email, normalizeEmail(user.email)),
              isNull(invites.acceptedAt),
              isNull(invites.revokedAt),
            ),
          );
      });
    },
  };
}

/**
 * A counter that cannot be reached allows the request (and logs): sign-in codes still need an
 * invite, expire in minutes and allow three attempts, and an outage already fails readiness.
 */
function failOpen(storage: ReturnType<typeof betterAuthRateStorage>, logger?: Logger) {
  return {
    async consume(key: string, rule: { window: number; max: number }) {
      try {
        return await storage.consume(key, rule);
      } catch {
        logger?.warn({ component: 'auth' }, 'rate limit counter unavailable; request allowed');
        return { allowed: true as const, retryAfter: null };
      }
    },
  };
}

/** Set by our own route from the address it worked out; a visitor's copy is dropped. */
export const CLIENT_ADDRESS_HEADER = 'x-omniop-client-address';

export function createAuth(deps: AuthDeps) {
  const { db, env, mailer, logger } = deps;
  const now = deps.now ?? (() => new Date());
  const hooks = registrationHooks({ db, env, now });
  const { google, github } = env.oauth;

  return betterAuth({
    appName: 'Omniop',
    baseURL: env.webOrigin,
    basePath: AUTH_BASE_PATH,
    secret: env.betterAuthSecret,
    trustedOrigins: [env.webOrigin],
    database: drizzleAdapter(db, {
      provider: 'pg',
      usePlural: true,
      schema: { users, sessions, accounts, verifications },
    }),
    advanced: {
      database: { generateId: 'uuid' },
      cookiePrefix: 'omniop',
      ipAddress: { ipAddressHeaders: [CLIENT_ADDRESS_HEADER] },
    },
    session: { expiresIn: 30 * DAY_SECONDS, updateAge: DAY_SECONDS },
    telemetry: { enabled: false },
    // Messages only: Better Auth's extra arguments can carry email addresses.
    logger: {
      level: 'warn',
      log: (level, message) => {
        if (level === 'error') logger?.error({ component: 'auth' }, message);
        else logger?.warn({ component: 'auth' }, message);
      },
    },
    onAPIError: { errorURL: `${env.webOrigin}/sign-in` },
    account: { accountLinking: { enabled: true, trustedProviders: ['google', 'github'] } },
    socialProviders: { ...(google ? { google } : {}), ...(github ? { github } : {}) },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customRules: {
        '/email-otp/send-verification-otp': { window: 60, max: 3 },
        '/sign-in/email-otp': { window: 60, max: 10 },
      },
      ...(deps.rateCounter
        ? { customStorage: failOpen(betterAuthRateStorage(deps.rateCounter), logger) }
        : {}),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Checked here, before the endpoint runs: errors thrown while sending are not returned.
        if (ctx.path === SEND_CODE_PATH && !mailer.available) {
          throw new APIError('SERVICE_UNAVAILABLE', {
            code: 'EMAIL_UNAVAILABLE',
            message: "Email sign-in isn't available yet.",
          });
        }
        const body = ctx.body as { email?: unknown } | undefined;
        if (
          EMAIL_PATHS.has(ctx.path) &&
          typeof body?.email === 'string' &&
          (await isSuspendedEmail(db, normalizeEmail(body.email)))
        ) {
          throw new APIError('FORBIDDEN', {
            code: 'ACCOUNT_SUSPENDED',
            message: 'This account is suspended.',
          });
        }
        if (EMAIL_PATHS.has(ctx.path) && typeof body?.email === 'string') {
          return { context: { body: { ...body, email: normalizeEmail(body.email) } } };
        }
      }),
    },
    databaseHooks: {
      // Every sign-in method creates a session here: a suspended person never gets one.
      session: {
        create: {
          before: async (session) => {
            if (await isSuspended(db, session.userId)) {
              throw new APIError('FORBIDDEN', {
                code: 'ACCOUNT_SUSPENDED',
                message: 'This account is suspended.',
              });
            }
          },
        },
      },
      user: {
        create: {
          before: async (user) => {
            await hooks.before(user);
          },
          after: async (user) => {
            await hooks.after(user);
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: SIGN_IN_CODE_MINUTES * 60,
        allowedAttempts: 3,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in') return;
          const address = normalizeEmail(email);
          const [existing] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, address))
            .limit(1);
          // Same answer either way: an uninvited address simply receives nothing.
          if (!existing && !(await isEligibleToRegister(db, env, address, now()))) return;
          // Not awaited, so invited and uninvited addresses take the same time to answer.
          mailer
            .send(
              signInCodeEmail({ to: address, code: otp, expiresInMinutes: SIGN_IN_CODE_MINUTES }),
            )
            .catch((error: unknown) => {
              logger?.error(
                { component: 'auth', error: error instanceof Error ? error.name : 'unknown' },
                'sign-in email failed',
              );
            });
        },
      }),
    ],
  });
}

export type OmniopAuth = ReturnType<typeof createAuth>;
