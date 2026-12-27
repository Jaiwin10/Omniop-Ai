import { EmailSchema } from '@omniop/contracts';
import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const positiveInt = z.coerce.number().int().positive();

/**
 * Used only when NODE_ENV is explicitly development or test, so local sessions survive restarts.
 * Anywhere else (including a deployment that forgot NODE_ENV) a real secret is required.
 */
const DEVELOPMENT_AUTH_SECRET = 'omniop-development-auth-secret-never-use-in-production';

/** An http(s) origin: scheme, host and optional port, nothing after it except one trailing slash. */
const WebOrigin = z
  .url({ protocol: /^https?$/ })
  .refine((value) => {
    const url = new URL(value);
    return (url.pathname === '/' || url.pathname === '') && !url.search && !url.hash;
  })
  .transform((value) => new URL(value).origin);

/** 32 random bytes in canonical base64, as `openssl rand -base64 32` prints them. */
function isKey32(value: string): boolean {
  return Buffer.from(value, 'base64').length === 32 && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}

/** Comma-separated email addresses, normalized. */
const EmailList = z.string().transform((value, ctx) => {
  const emails: string[] = [];
  for (const part of value.split(',')) {
    if (part.trim() === '') continue;
    const parsed = EmailSchema.safeParse(part);
    if (!parsed.success) {
      ctx.addIssue({ code: 'custom', message: 'invalid email' });
      return z.NEVER;
    }
    emails.push(parsed.data);
  }
  return emails;
});

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/.+/),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: WebOrigin.default('http://localhost:3000'),
  AI_MONTHLY_HARD_LIMIT_USD: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .default('10'),
  RATE_LIMIT_MAX: positiveInt.default(300),
  RATE_LIMIT_STORE: z.enum(['memory', 'postgres']).optional(),
  TRUST_PROXY: z.string().trim().min(1).max(500).optional(),
  CLIENT_IP_HEADER: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{1,100}$/)
    .optional(),
  RATE_LIMIT_WINDOW_MS: positiveInt.default(60_000),
  READINESS_TIMEOUT_MS: positiveInt.default(2_000),
  DATABASE_CONNECT_TIMEOUT_MS: positiveInt.default(5_000),
  DATABASE_STATEMENT_TIMEOUT_MS: positiveInt.default(30_000),
  WORKER_HEARTBEAT_CRON: z.string().min(1).default('*/5 * * * *'),
  REGISTRY_INGEST_CRON: z.string().min(1).default('17 3 * * *'),
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  ADMIN_EMAILS: EmailList.optional(),
  MAIL_TRANSPORT: z.enum(['dev', 'disabled', 'resend']).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  /** "Name <address@domain>" or a bare address, on a domain verified in Resend. */
  MAIL_FROM: z
    .string()
    .trim()
    .max(200)
    .refine((value) => {
      const address = value.match(/<([^<>]+)>$/)?.[1] ?? value;
      return EmailSchema.safeParse(address).success;
    })
    .optional(),
  SIGNUP_MODE: z.enum(['invite', 'open']).default('invite'),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  GITHUB_CLIENT_ID: z.string().min(1).optional(),
  GITHUB_CLIENT_SECRET: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  /** Lets a scheduler (Cloud Scheduler) refresh the catalogue on hosts that sleep when idle. */
  CATALOG_REFRESH_TOKEN: z.string().min(32).max(200).optional(),
  KEY_ENCRYPTION_KEY: z.string().refine(isKey32).optional(),
  /** Retired master keys, comma-separated, kept only until stored keys are re-wrapped (KI-54). */
  KEY_ENCRYPTION_KEY_PREVIOUS: z
    .string()
    .transform((value) =>
      value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .refine((keys) => keys.length > 0 && keys.every(isKey32))
    .optional(),
  AI_PROVIDER: z.enum(['gemini', 'fake']).default('gemini'),
  AI_USER_DAILY_LIMIT_USD: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .default('0.50'),
  AI_CHAT_DAILY_MESSAGES: positiveInt.default(200),
  AI_EXTRACTION_DAILY: positiveInt.default(30),
  AI_CHAT_MODEL: z
    .string()
    .regex(/^[a-z0-9-]+\/[A-Za-z0-9._:-]+$/)
    .default('google/gemini-3.5-flash-lite'),
  AI_EXTRACTION_MODEL: z
    .string()
    .regex(/^[a-z0-9-]+\/[A-Za-z0-9._:-]+$/)
    .optional(),
});

type Variable = keyof typeof schema.shape;

/** Value-free descriptions of what each variable must contain (never echo the received value). */
const EXPECTATIONS: Record<Variable, string> = {
  NODE_ENV: 'must be one of development, test, production',
  LOG_LEVEL: `must be one of ${LOG_LEVELS.join(', ')}`,
  DATABASE_URL: 'must be a postgres:// or postgresql:// connection string',
  API_HOST: 'must be a non-empty host name or address',
  API_PORT: 'must be an integer between 1 and 65535',
  WEB_ORIGIN: 'must be an http(s) origin without a path, for example https://omniop.example',
  AI_MONTHLY_HARD_LIMIT_USD:
    'must be a non-negative amount with at most two decimals (for example 10 or 12.50)',
  RATE_LIMIT_MAX: 'must be a positive integer',
  RATE_LIMIT_STORE: 'must be memory or postgres',
  TRUST_PROXY:
    'must list the proxy addresses to trust: names (loopback, uniquelocal), IPs or CIDR ranges, comma-separated',
  CLIENT_IP_HEADER: 'must be one header name, for example cf-connecting-ip',
  RATE_LIMIT_WINDOW_MS: 'must be a positive integer number of milliseconds',
  READINESS_TIMEOUT_MS: 'must be a positive integer number of milliseconds',
  DATABASE_CONNECT_TIMEOUT_MS: 'must be a positive integer number of milliseconds',
  DATABASE_STATEMENT_TIMEOUT_MS: 'must be a positive integer number of milliseconds',
  WORKER_HEARTBEAT_CRON: 'must be a non-empty cron expression',
  REGISTRY_INGEST_CRON: 'must be a non-empty cron expression (UTC)',
  BETTER_AUTH_SECRET: 'must be at least 32 characters (for example: openssl rand -base64 32)',
  ADMIN_EMAILS: 'must be a comma-separated list of email addresses',
  MAIL_TRANSPORT:
    'must be dev, disabled or resend; dev needs NODE_ENV set explicitly to development or test',
  RESEND_API_KEY: 'must be the Resend API key when MAIL_TRANSPORT is resend',
  MAIL_FROM:
    'must be a sender address on a domain verified in Resend, e.g. Omniop <hello@your-domain.com>',
  SIGNUP_MODE: 'must be invite (only invited people and admins) or open (anyone can sign up)',
  GOOGLE_CLIENT_ID: 'must be set together with GOOGLE_CLIENT_SECRET',
  GOOGLE_CLIENT_SECRET: 'must be set together with GOOGLE_CLIENT_ID',
  GITHUB_CLIENT_ID: 'must be set together with GITHUB_CLIENT_SECRET',
  GITHUB_CLIENT_SECRET: 'must be set together with GITHUB_CLIENT_ID',
  GEMINI_API_KEY: 'must be a non-empty API key',
  KEY_ENCRYPTION_KEY: 'must be 32 random bytes in base64 (openssl rand -base64 32)',
  KEY_ENCRYPTION_KEY_PREVIOUS:
    'must list retired keys, each 32 bytes of base64, comma-separated, never the current key',
  AI_PROVIDER: 'must be gemini or fake; fake needs NODE_ENV set explicitly to development or test',
  AI_USER_DAILY_LIMIT_USD:
    'must be a non-negative amount with at most two decimals (for example 0.50)',
  AI_CHAT_DAILY_MESSAGES: 'must be a positive integer',
  AI_EXTRACTION_DAILY: 'must be a positive integer',
  AI_CHAT_MODEL:
    'must be provider/model as the registry names it, e.g. google/gemini-3.5-flash-lite',
  AI_EXTRACTION_MODEL: 'must be provider/model as the registry names it, like AI_CHAT_MODEL',
  CATALOG_REFRESH_TOKEN: 'must be a random secret of 32 to 200 characters',
};

const OAUTH_PAIRS = [
  ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
  ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
] as const;

/**
 * Development conveniences that weaken security (a public auth secret, a readable mailbox) apply
 * only when NODE_ENV is explicitly development or test: forgetting NODE_ENV must fail safe.
 */
const isExplicitlyLocal = (input: Record<string, string>) =>
  input.NODE_ENV === 'development' || input.NODE_ENV === 'test';

/** Rules that span variables, checked on the raw input so every problem is reported at once. */
function crossVariableProblems(
  input: Record<string, string>,
  options: ServerEnvOptions,
): Variable[] {
  const problems: Variable[] = [];
  const local = isExplicitlyLocal(input);
  const keyMissing = input.KEY_ENCRYPTION_KEY === undefined;
  if (keyMissing && options.requireKeyEncryptionKey && !local) problems.push('KEY_ENCRYPTION_KEY');
  if (keyMissing && input.KEY_ENCRYPTION_KEY_PREVIOUS !== undefined) {
    problems.push('KEY_ENCRYPTION_KEY');
  }
  if (
    !keyMissing &&
    input.KEY_ENCRYPTION_KEY_PREVIOUS?.split(',')
      .map((part) => part.trim())
      .includes(input.KEY_ENCRYPTION_KEY as string)
  ) {
    problems.push('KEY_ENCRYPTION_KEY_PREVIOUS');
  }
  if (!local && input.BETTER_AUTH_SECRET === undefined) problems.push('BETTER_AUTH_SECRET');
  if (!local && input.MAIL_TRANSPORT === 'dev') problems.push('MAIL_TRANSPORT');
  if (!local && input.AI_PROVIDER === 'fake') problems.push('AI_PROVIDER');
  if (input.MAIL_TRANSPORT === 'resend') {
    if (input.RESEND_API_KEY === undefined) problems.push('RESEND_API_KEY');
    if (input.MAIL_FROM === undefined) problems.push('MAIL_FROM');
  }
  for (const [id, secret] of OAUTH_PAIRS) {
    if (input[id] !== undefined && input[secret] === undefined) problems.push(secret);
    if (input[secret] !== undefined && input[id] === undefined) problems.push(id);
  }
  return problems;
}

export type LogLevel = (typeof LOG_LEVELS)[number];
export type OAuthClient = { clientId: string; clientSecret: string };
export type MailTransport = 'dev' | 'disabled' | 'resend';

export type ServerEnv = {
  nodeEnv: 'development' | 'test' | 'production';
  logLevel: LogLevel;
  databaseUrl: string;
  apiHost: string;
  apiPort: number;
  webOrigin: string;
  /** Decimal string, e.g. "10" or "12.50"; kept as a string to avoid floating-point money. */
  aiMonthlyHardLimitUsd: string;
  /** Gemini API key; without it, Omniop's AI features say they are unavailable. */
  geminiApiKey?: string;
  /** Secret a scheduler sends to refresh the catalogue; without it the refresh address is off. */
  catalogRefreshToken?: string;
  /** Master key for people's own provider keys (ProofLab); without it they cannot be added. */
  keyEncryptionKey?: string;
  /** Retired master keys that still open older sealed keys until they are re-wrapped. */
  keyEncryptionKeysPrevious: string[];
  /** `fake` is a scripted provider for development and tests only. */
  aiProvider: 'gemini' | 'fake';
  aiUserDailyLimitUsd: string;
  aiChatDailyMessages: number;
  /** Project descriptions a person can have analysed per UTC day. */
  aiExtractionDaily: number;
  /** The model chat uses, as the registry names it; it must have registry prices. */
  aiChatModel: { provider: string; model: string };
  /** Project analysis; the chat model unless AI_EXTRACTION_MODEL routes it elsewhere. */
  aiExtractionModel: { provider: string; model: string };
  rateLimitMax: number;
  /**
   * Where rate-limit counters live. `postgres` (the production default) shares them between API
   * instances; `memory` (the local default) keeps them per process.
   */
  rateLimitStore: 'memory' | 'postgres';
  /** Proxies whose X-Forwarded-For is trusted for the client address; false trusts none. */
  trustProxy: false | string[];
  /** A header the host's edge always sets to the visitor's address; null uses `trustProxy`. */
  clientIpHeader: string | null;
  rateLimitWindowMs: number;
  readinessTimeoutMs: number;
  /** How long to wait for a new database connection before failing the request. */
  databaseConnectTimeoutMs: number;
  /** The longest a single API database statement may run before PostgreSQL cancels it. */
  databaseStatementTimeoutMs: number;
  workerHeartbeatCron: string;
  /** When registry sources are ingested, as cron in UTC. */
  registryIngestCron: string;
  /** Signs sessions. A fixed development value outside production; required in production. */
  betterAuthSecret: string;
  /** Normalized addresses that may sign in without an invite and use the admin pages. */
  adminEmails: string[];
  /** `dev` keeps mail in an in-memory mailbox; `resend` sends it; `disabled` sends nothing. */
  mailTransport: MailTransport;
  /** Set when mailTransport is `resend`. */
  resend?: { apiKey: string; from: string };
  /** `invite`: only invited people and admins can sign up; `open`: anyone can. */
  signupMode: 'invite' | 'open';
  /** Sign-in providers that are fully configured; absent means the button is not shown. */
  oauth: { google?: OAuthClient; github?: OAuthClient };
};

export type EnvIssue = { variable: string; problem: string };

export type ServerEnvOptions = {
  /**
   * The API stores people's own provider keys, so in production it must not start without the
   * master key; the worker never opens them and does not need it.
   */
  requireKeyEncryptionKey?: boolean;
};

export class EnvValidationError extends Error {
  readonly issues: EnvIssue[];

  constructor(issues: EnvIssue[]) {
    super(
      `Invalid environment configuration:\n${issues
        .map((issue) => `- ${issue.variable} ${issue.problem}`)
        .join('\n')}`,
    );
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Validates and normalizes server environment variables. Empty strings count as unset,
 * so a copied `.env.example` falls back to defaults. Throws EnvValidationError listing every
 * invalid variable without revealing any received value.
 */
const modelRef = (value: string) => ({
  provider: value.split('/')[0] ?? '',
  model: value.split('/').slice(1).join('/'),
});

export function loadServerEnv(
  source: Record<string, string | undefined> = process.env,
  options: ServerEnvOptions = {},
): ServerEnv {
  const input: Record<string, string> = {};
  for (const variable of Object.keys(schema.shape)) {
    const value = source[variable];
    if (value !== undefined && value !== '') input[variable] = value;
  }

  const result = schema.safeParse(input);
  const issues: EnvIssue[] = [];
  const seen = new Set<Variable>();
  const report = (variable: Variable) => {
    if (seen.has(variable)) return;
    seen.add(variable);
    issues.push({
      variable,
      problem: input[variable] === undefined ? 'is required' : EXPECTATIONS[variable],
    });
  };
  if (!result.success) {
    for (const issue of result.error.issues) report(String(issue.path[0]) as Variable);
  }
  for (const variable of crossVariableProblems(input, options)) report(variable);
  if (!result.success || issues.length > 0) throw new EnvValidationError(issues);

  const env = result.data;
  const local = isExplicitlyLocal(input);
  const oauthClient = (clientId?: string, clientSecret?: string): OAuthClient | undefined =>
    clientId && clientSecret ? { clientId, clientSecret } : undefined;
  const google = oauthClient(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET);
  const github = oauthClient(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET);
  return {
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    apiHost: env.API_HOST,
    apiPort: env.API_PORT,
    webOrigin: env.WEB_ORIGIN,
    aiMonthlyHardLimitUsd: env.AI_MONTHLY_HARD_LIMIT_USD,
    ...(env.GEMINI_API_KEY ? { geminiApiKey: env.GEMINI_API_KEY } : {}),
    ...(env.CATALOG_REFRESH_TOKEN ? { catalogRefreshToken: env.CATALOG_REFRESH_TOKEN } : {}),
    ...(env.KEY_ENCRYPTION_KEY ? { keyEncryptionKey: env.KEY_ENCRYPTION_KEY } : {}),
    keyEncryptionKeysPrevious: env.KEY_ENCRYPTION_KEY_PREVIOUS ?? [],
    aiProvider: env.AI_PROVIDER,
    aiUserDailyLimitUsd: env.AI_USER_DAILY_LIMIT_USD,
    aiChatDailyMessages: env.AI_CHAT_DAILY_MESSAGES,
    aiExtractionDaily: env.AI_EXTRACTION_DAILY,
    aiChatModel: modelRef(env.AI_CHAT_MODEL),
    aiExtractionModel: modelRef(env.AI_EXTRACTION_MODEL ?? env.AI_CHAT_MODEL),
    rateLimitMax: env.RATE_LIMIT_MAX,
    rateLimitStore: env.RATE_LIMIT_STORE ?? (env.NODE_ENV === 'production' ? 'postgres' : 'memory'),
    trustProxy: env.TRUST_PROXY
      ? env.TRUST_PROXY.split(',')
          .map((entry) => entry.trim())
          .filter(Boolean)
      : false,
    clientIpHeader: env.CLIENT_IP_HEADER ?? null,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
    readinessTimeoutMs: env.READINESS_TIMEOUT_MS,
    databaseConnectTimeoutMs: env.DATABASE_CONNECT_TIMEOUT_MS,
    databaseStatementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS,
    workerHeartbeatCron: env.WORKER_HEARTBEAT_CRON,
    registryIngestCron: env.REGISTRY_INGEST_CRON,
    betterAuthSecret: env.BETTER_AUTH_SECRET ?? DEVELOPMENT_AUTH_SECRET,
    adminEmails: env.ADMIN_EMAILS ?? [],
    mailTransport: env.MAIL_TRANSPORT ?? (local ? 'dev' : 'disabled'),
    ...(env.MAIL_TRANSPORT === 'resend' && env.RESEND_API_KEY && env.MAIL_FROM
      ? { resend: { apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM } }
      : {}),
    signupMode: env.SIGNUP_MODE,
    oauth: { ...(google ? { google } : {}), ...(github ? { github } : {}) },
  };
}

export type DatabaseEnv = { databaseUrl: string; logLevel: LogLevel };

const databaseSchema = schema.pick({ DATABASE_URL: true, LOG_LEVEL: true });

/**
 * Only what database tooling (migrations) needs. Unlike loadServerEnv it requires no app secrets,
 * so a migration can run anywhere the database URL is known.
 */
export function loadDatabaseEnv(
  source: Record<string, string | undefined> = process.env,
): DatabaseEnv {
  const input: Record<string, string> = {};
  for (const variable of ['DATABASE_URL', 'LOG_LEVEL'] as const) {
    const value = source[variable];
    if (value !== undefined && value !== '') input[variable] = value;
  }
  const result = databaseSchema.safeParse(input);
  if (!result.success) {
    const variables = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new EnvValidationError(
      variables.map((variable) => ({
        variable,
        problem: input[variable] === undefined ? 'is required' : EXPECTATIONS[variable as Variable],
      })),
    );
  }
  return { databaseUrl: result.data.DATABASE_URL, logLevel: result.data.LOG_LEVEL };
}
