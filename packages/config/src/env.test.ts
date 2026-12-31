import { describe, expect, it } from 'vitest';
import { EnvValidationError, loadDatabaseEnv, loadServerEnv } from './env';

const DATABASE_URL = 'postgres://u:p@localhost:5432/db';

function captureError(fn: () => unknown): EnvValidationError {
  try {
    fn();
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error('expected loadServerEnv to throw');
}

describe('loadServerEnv', () => {
  it('applies defaults', () => {
    const env = loadServerEnv({ DATABASE_URL, NODE_ENV: 'development' });
    expect(env.apiPort).toBe(4000);
    expect(env.aiMonthlyHardLimitUsd).toBe('10');
    expect(env.readinessTimeoutMs).toBe(2000);
    expect(env.databaseConnectTimeoutMs).toBe(5000);
    expect(env.databaseStatementTimeoutMs).toBe(30000);
    expect(env.rateLimitStore).toBe('memory');
    expect(env.workerHeartbeatCron).toBe('*/5 * * * *');
    expect(env.nodeEnv).toBe('development');
    expect(env.databaseUrl).toBe(DATABASE_URL);
  });

  it('requires DATABASE_URL', () => {
    const error = captureError(() => loadServerEnv({}));
    expect(error.issues).toContainEqual(expect.objectContaining({ variable: 'DATABASE_URL' }));
  });

  it('rejects invalid values without echoing them', () => {
    const error = captureError(() =>
      loadServerEnv({
        DATABASE_URL: 'mysql://user:SuperSecret123@h/db',
        AI_MONTHLY_HARD_LIMIT_USD: '-5',
        API_PORT: '70000',
      }),
    );
    const variables = error.issues.map((issue) => issue.variable);
    expect(variables).toEqual(
      expect.arrayContaining(['DATABASE_URL', 'AI_MONTHLY_HARD_LIMIT_USD', 'API_PORT']),
    );
    expect(error.message).not.toContain('SuperSecret123');
    expect(JSON.stringify(error.issues)).not.toContain('SuperSecret123');
  });

  it('accepts a decimal spending cap', () => {
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', AI_MONTHLY_HARD_LIMIT_USD: '12.50' })
        .aiMonthlyHardLimitUsd,
    ).toBe('12.50');
    expect(() =>
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', AI_MONTHLY_HARD_LIMIT_USD: 'abc' }),
    ).toThrow(EnvValidationError);
  });
});

describe('accounts and mail configuration', () => {
  const PRODUCTION = {
    DATABASE_URL,
    NODE_ENV: 'production',
    BETTER_AUTH_SECRET: 's'.repeat(32),
  };

  it('requires a strong auth secret in production', () => {
    const missing = captureError(() => loadServerEnv({ DATABASE_URL, NODE_ENV: 'production' }));
    expect(missing.issues).toContainEqual({
      variable: 'BETTER_AUTH_SECRET',
      problem: 'is required',
    });
    const short = captureError(() =>
      loadServerEnv({ ...PRODUCTION, BETTER_AUTH_SECRET: 'x'.repeat(31) }),
    );
    expect(short.issues.map((issue) => issue.variable)).toEqual(['BETTER_AUTH_SECRET']);
    expect(short.message).not.toContain('x'.repeat(31));
  });

  it('uses one fixed development secret outside production', () => {
    const development = loadServerEnv({ DATABASE_URL, NODE_ENV: 'development' });
    expect(development.betterAuthSecret.length).toBeGreaterThanOrEqual(32);
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' }).betterAuthSecret).toBe(
      development.betterAuthSecret,
    );
    expect(loadServerEnv(PRODUCTION).betterAuthSecret).toBe('s'.repeat(32));
  });

  it('normalizes admin emails and rejects invalid ones without echoing them', () => {
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', ADMIN_EMAILS: ' Ana@X.com, b@y.io ' })
        .adminEmails,
    ).toEqual(['ana@x.com', 'b@y.io']);
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'development' }).adminEmails).toEqual([]);
    const invalid = captureError(() =>
      loadServerEnv({
        DATABASE_URL,
        NODE_ENV: 'development',
        ADMIN_EMAILS: 'ana@x.com, not-an-email',
      }),
    );
    expect(invalid.issues.map((issue) => issue.variable)).toEqual(['ADMIN_EMAILS']);
    expect(invalid.message).not.toContain('not-an-email');
  });

  it('sends mail to the development mailbox, never in production', () => {
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'development' }).mailTransport).toBe('dev');
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' }).mailTransport).toBe('dev');
    expect(loadServerEnv(PRODUCTION).mailTransport).toBe('disabled');
    const devInProduction = captureError(() =>
      loadServerEnv({ ...PRODUCTION, MAIL_TRANSPORT: 'dev' }),
    );
    expect(devInProduction.issues.map((issue) => issue.variable)).toEqual(['MAIL_TRANSPORT']);
  });

  it('needs both halves of an OAuth client', () => {
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'development' }).oauth).toEqual({});
    expect(
      loadServerEnv({
        DATABASE_URL,
        NODE_ENV: 'development',
        GITHUB_CLIENT_ID: 'id',
        GITHUB_CLIENT_SECRET: 'secret',
      }).oauth,
    ).toEqual({ github: { clientId: 'id', clientSecret: 'secret' } });
    const googleIdOnly = captureError(() =>
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', GOOGLE_CLIENT_ID: 'id' }),
    );
    expect(googleIdOnly.issues).toEqual([
      { variable: 'GOOGLE_CLIENT_SECRET', problem: 'is required' },
    ]);
    const githubSecretOnly = captureError(() =>
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', GITHUB_CLIENT_SECRET: 'secret-only' }),
    );
    expect(githubSecretOnly.issues).toEqual([
      { variable: 'GITHUB_CLIENT_ID', problem: 'is required' },
    ]);
    expect(githubSecretOnly.message).not.toContain('secret-only');
  });

  it('sends real email through Resend only with a key and a sender address', () => {
    const resend = loadServerEnv({
      ...PRODUCTION,
      MAIL_TRANSPORT: 'resend',
      RESEND_API_KEY: 're_test_key',
      MAIL_FROM: 'Omniop <hello@omniop.test>',
    });
    expect(resend.mailTransport).toBe('resend');
    expect(resend.resend).toEqual({ apiKey: 're_test_key', from: 'Omniop <hello@omniop.test>' });
    expect(loadServerEnv(PRODUCTION).resend).toBeUndefined();

    const missing = captureError(() => loadServerEnv({ ...PRODUCTION, MAIL_TRANSPORT: 'resend' }));
    expect(missing.issues).toEqual([
      { variable: 'RESEND_API_KEY', problem: 'is required' },
      { variable: 'MAIL_FROM', problem: 'is required' },
    ]);
    const badFrom = captureError(() =>
      loadServerEnv({
        ...PRODUCTION,
        MAIL_TRANSPORT: 'resend',
        RESEND_API_KEY: 're_secret_value',
        MAIL_FROM: 'not an address',
      }),
    );
    expect(badFrom.issues.map((issue) => issue.variable)).toEqual(['MAIL_FROM']);
    expect(badFrom.message).not.toContain('re_secret_value');
    expect(
      loadServerEnv({
        ...PRODUCTION,
        MAIL_TRANSPORT: 'resend',
        RESEND_API_KEY: 'k',
        MAIL_FROM: 'hello@omniop.test',
      }).resend?.from,
    ).toBe('hello@omniop.test');
  });

  it('keeps sign-up invite-only unless it is opened to everyone', () => {
    expect(loadServerEnv(PRODUCTION).signupMode).toBe('invite');
    expect(loadServerEnv({ ...PRODUCTION, SIGNUP_MODE: 'open' }).signupMode).toBe('open');
    const bad = captureError(() => loadServerEnv({ ...PRODUCTION, SIGNUP_MODE: 'everyone' }));
    expect(bad.issues.map((issue) => issue.variable)).toEqual(['SIGNUP_MODE']);
  });

  it('accepts only an http(s) origin as the web origin', () => {
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', WEB_ORIGIN: 'https://omniop.test/' })
        .webOrigin,
    ).toBe('https://omniop.test');
    for (const value of ['ftp://x.test', 'https://omniop.test/app', 'javascript:alert(1)']) {
      const error = captureError(() =>
        loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', WEB_ORIGIN: value }),
      );
      expect(error.issues.map((issue) => issue.variable)).toEqual(['WEB_ORIGIN']);
    }
  });

  it('without an explicit NODE_ENV, nothing falls back to the development secret or mailbox', () => {
    // A deployment that forgets NODE_ENV must not sign sessions with the public development
    // secret or publish sign-in codes through the development mailbox.
    const missingSecret = captureError(() => loadServerEnv({ DATABASE_URL }));
    expect(missingSecret.issues).toContainEqual({
      variable: 'BETTER_AUTH_SECRET',
      problem: 'is required',
    });
    const configured = loadServerEnv({ DATABASE_URL, BETTER_AUTH_SECRET: 's'.repeat(32) });
    expect(configured.mailTransport).toBe('disabled');
    const devMail = captureError(() =>
      loadServerEnv({ DATABASE_URL, BETTER_AUTH_SECRET: 's'.repeat(32), MAIL_TRANSPORT: 'dev' }),
    );
    expect(devMail.issues.map((issue) => issue.variable)).toEqual(['MAIL_TRANSPORT']);
  });
});

describe('loadDatabaseEnv', () => {
  it('needs only the database URL, so migrations run without app secrets', () => {
    expect(loadDatabaseEnv({ DATABASE_URL })).toEqual({
      databaseUrl: DATABASE_URL,
      logLevel: 'info',
    });
  });

  it('rejects a bad database URL without echoing it', () => {
    const error = captureError(() => loadDatabaseEnv({ DATABASE_URL: 'mysql://secret@x/db' }));
    expect(error.issues.map((issue) => issue.variable)).toEqual(['DATABASE_URL']);
    expect(error.message).not.toContain('secret@x');
  });
});

describe('AI configuration', () => {
  const PRODUCTION = { DATABASE_URL, NODE_ENV: 'production', BETTER_AUTH_SECRET: 's'.repeat(32) };

  it('defaults to Gemini with per-person limits, and no key means no provider', () => {
    const env = loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' });
    expect(env.aiProvider).toBe('gemini');
    expect(env.geminiApiKey).toBeUndefined();
    expect(env.aiUserDailyLimitUsd).toBe('0.50');
    expect(env.aiChatDailyMessages).toBe(200);
    expect(env.aiExtractionDaily).toBe(30);
  });

  it('reads the Gemini key and the limits', () => {
    const env = loadServerEnv({
      DATABASE_URL,
      NODE_ENV: 'test',
      GEMINI_API_KEY: 'key-value',
      AI_USER_DAILY_LIMIT_USD: '1.25',
      AI_CHAT_DAILY_MESSAGES: '50',
    });
    expect(env.geminiApiKey).toBe('key-value');
    expect(env.aiUserDailyLimitUsd).toBe('1.25');
    expect(env.aiChatDailyMessages).toBe(50);
  });

  it('reads the key-encryption key only when it is 32 bytes of base64', () => {
    const key = Buffer.alloc(32, 7).toString('base64');
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', KEY_ENCRYPTION_KEY: key }).keyEncryptionKey,
    ).toBe(key);
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' }).keyEncryptionKey).toBeUndefined();
    const short = captureError(() =>
      loadServerEnv({
        DATABASE_URL,
        NODE_ENV: 'test',
        KEY_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64'),
      }),
    );
    expect(short.issues.map((issue) => issue.variable)).toEqual(['KEY_ENCRYPTION_KEY']);
    expect(short.message).not.toContain(Buffer.alloc(16).toString('base64'));
  });

  describe('key-encryption key for the API in production', () => {
    const PRODUCTION = { DATABASE_URL, NODE_ENV: 'production', BETTER_AUTH_SECRET: 's'.repeat(32) };
    const key = (fill: number) => Buffer.alloc(32, fill).toString('base64');

    it('is required when the API starts in production, so it cannot launch without it', () => {
      const missing = captureError(() =>
        loadServerEnv(PRODUCTION, { requireKeyEncryptionKey: true }),
      );
      expect(missing.issues).toContainEqual({
        variable: 'KEY_ENCRYPTION_KEY',
        problem: 'is required',
      });
      expect(
        loadServerEnv(
          { ...PRODUCTION, KEY_ENCRYPTION_KEY: key(1) },
          { requireKeyEncryptionKey: true },
        ).keyEncryptionKey,
      ).toBe(key(1));
    });

    it('is not required by the worker or outside production', () => {
      expect(loadServerEnv(PRODUCTION).keyEncryptionKey).toBeUndefined();
      expect(
        loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' }, { requireKeyEncryptionKey: true })
          .keyEncryptionKey,
      ).toBeUndefined();
    });

    it('reads retired keys for rotation, each 32 bytes of base64, never echoing them', () => {
      const env = loadServerEnv({
        DATABASE_URL,
        NODE_ENV: 'test',
        KEY_ENCRYPTION_KEY: key(1),
        KEY_ENCRYPTION_KEY_PREVIOUS: `${key(2)}, ${key(3)}`,
      });
      expect(env.keyEncryptionKeysPrevious).toEqual([key(2), key(3)]);
      expect(
        loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', KEY_ENCRYPTION_KEY: key(1) })
          .keyEncryptionKeysPrevious,
      ).toEqual([]);
      const bad = captureError(() =>
        loadServerEnv({
          DATABASE_URL,
          NODE_ENV: 'test',
          KEY_ENCRYPTION_KEY: key(1),
          KEY_ENCRYPTION_KEY_PREVIOUS: `${key(2)},short`,
        }),
      );
      expect(bad.issues.map((issue) => issue.variable)).toEqual(['KEY_ENCRYPTION_KEY_PREVIOUS']);
      expect(bad.message).not.toContain(key(2));
    });

    it('refuses retired keys without a current key, or the current key listed as retired', () => {
      const alone = captureError(() =>
        loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', KEY_ENCRYPTION_KEY_PREVIOUS: key(2) }),
      );
      expect(alone.issues.map((issue) => issue.variable)).toEqual(['KEY_ENCRYPTION_KEY']);
      const same = captureError(() =>
        loadServerEnv({
          DATABASE_URL,
          NODE_ENV: 'test',
          KEY_ENCRYPTION_KEY: key(1),
          KEY_ENCRYPTION_KEY_PREVIOUS: key(1),
        }),
      );
      expect(same.issues.map((issue) => issue.variable)).toEqual(['KEY_ENCRYPTION_KEY_PREVIOUS']);
    });
  });

  it('routes project analysis to its own model, else the chat model', () => {
    const base = { DATABASE_URL, NODE_ENV: 'test', AI_CHAT_MODEL: 'google/gemini-2.5-flash' };
    expect(loadServerEnv(base).aiExtractionModel).toEqual({
      provider: 'google',
      model: 'gemini-2.5-flash',
    });
    expect(
      loadServerEnv({ ...base, AI_EXTRACTION_MODEL: 'anthropic/claude-haiku-4-5' })
        .aiExtractionModel,
    ).toEqual({
      provider: 'anthropic',
      model: 'claude-haiku-4-5',
    });
    const bad = captureError(() => loadServerEnv({ ...base, AI_EXTRACTION_MODEL: 'no slash' }));
    expect(bad.issues.map((issue) => issue.variable)).toEqual(['AI_EXTRACTION_MODEL']);
  });

  it('allows the scripted fake provider only in development and tests', () => {
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', AI_PROVIDER: 'fake' }).aiProvider).toBe(
      'fake',
    );
    const inProduction = captureError(() => loadServerEnv({ ...PRODUCTION, AI_PROVIDER: 'fake' }));
    expect(inProduction.issues.map((issue) => issue.variable)).toEqual(['AI_PROVIDER']);
  });

  it('names the chat model as provider/model, defaulting to Gemini 3.5 Flash-Lite', () => {
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' }).aiChatModel).toEqual({
      provider: 'google',
      model: 'gemini-3.5-flash-lite',
    });
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', AI_CHAT_MODEL: 'google/gemini-2.5-flash' })
        .aiChatModel,
    ).toEqual({ provider: 'google', model: 'gemini-2.5-flash' });
    const bad = captureError(() =>
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', AI_CHAT_MODEL: 'just-a-model' }),
    );
    expect(bad.issues.map((issue) => issue.variable)).toEqual(['AI_CHAT_MODEL']);
  });

  it('rejects a malformed daily limit without echoing it', () => {
    const error = captureError(() =>
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', AI_USER_DAILY_LIMIT_USD: 'lots' }),
    );
    expect(error.issues.map((issue) => issue.variable)).toEqual(['AI_USER_DAILY_LIMIT_USD']);
    expect(error.message).not.toContain('lots');
  });
});

describe('proxy trust', () => {
  it('trusts no proxy unless told which addresses are proxies', () => {
    expect(loadServerEnv({ DATABASE_URL, NODE_ENV: 'test' }).trustProxy).toBe(false);
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', TRUST_PROXY: 'loopback, 10.0.0.0/8' })
        .trustProxy,
    ).toEqual(['loopback', '10.0.0.0/8']);
  });

  it('reads the visitor address from a named header only when told to', () => {
    const load = (value?: string) =>
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'test', CLIENT_IP_HEADER: value });
    expect(load().clientIpHeader).toBeNull();
    expect(load('CF-Connecting-IP').clientIpHeader).toBe('cf-connecting-ip');
    expect(captureError(() => load('two, headers')).issues.map((i) => i.variable)).toEqual([
      'CLIENT_IP_HEADER',
    ]);
  });

  it('shares rate-limit counters through PostgreSQL in production unless told otherwise', () => {
    const production = {
      DATABASE_URL,
      NODE_ENV: 'production',
      BETTER_AUTH_SECRET: 's'.repeat(32),
      KEY_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    };
    expect(loadServerEnv(production).rateLimitStore).toBe('postgres');
    expect(loadServerEnv({ ...production, RATE_LIMIT_STORE: 'memory' }).rateLimitStore).toBe(
      'memory',
    );
    expect(
      loadServerEnv({ DATABASE_URL, NODE_ENV: 'development', RATE_LIMIT_STORE: 'postgres' })
        .rateLimitStore,
    ).toBe('postgres');
  });
});
