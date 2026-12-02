import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const positiveInt = z.coerce.number().int().positive();

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/.+/),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  AI_MONTHLY_HARD_LIMIT_USD: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .default('10'),
  RATE_LIMIT_MAX: positiveInt.default(300),
  RATE_LIMIT_WINDOW_MS: positiveInt.default(60_000),
  READINESS_TIMEOUT_MS: positiveInt.default(2_000),
  WORKER_HEARTBEAT_CRON: z.string().min(1).default('*/5 * * * *'),
});

type Variable = keyof typeof schema.shape;

/** Value-free descriptions of what each variable must contain (never echo the received value). */
const EXPECTATIONS: Record<Variable, string> = {
  NODE_ENV: 'must be one of development, test, production',
  LOG_LEVEL: `must be one of ${LOG_LEVELS.join(', ')}`,
  DATABASE_URL: 'must be a postgres:// or postgresql:// connection string',
  API_HOST: 'must be a non-empty host name or address',
  API_PORT: 'must be an integer between 1 and 65535',
  WEB_ORIGIN: 'must be an absolute URL',
  AI_MONTHLY_HARD_LIMIT_USD:
    'must be a non-negative amount with at most two decimals (for example 10 or 12.50)',
  RATE_LIMIT_MAX: 'must be a positive integer',
  RATE_LIMIT_WINDOW_MS: 'must be a positive integer number of milliseconds',
  READINESS_TIMEOUT_MS: 'must be a positive integer number of milliseconds',
  WORKER_HEARTBEAT_CRON: 'must be a non-empty cron expression',
};

export type LogLevel = (typeof LOG_LEVELS)[number];

export type ServerEnv = {
  nodeEnv: 'development' | 'test' | 'production';
  logLevel: LogLevel;
  databaseUrl: string;
  apiHost: string;
  apiPort: number;
  webOrigin: string;
  /** Decimal string, e.g. "10" or "12.50"; kept as a string to avoid floating-point money. */
  aiMonthlyHardLimitUsd: string;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  readinessTimeoutMs: number;
  workerHeartbeatCron: string;
};

export type EnvIssue = { variable: string; problem: string };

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
export function loadServerEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  const input: Record<string, string> = {};
  for (const variable of Object.keys(schema.shape)) {
    const value = source[variable];
    if (value !== undefined && value !== '') input[variable] = value;
  }

  const result = schema.safeParse(input);
  if (!result.success) {
    const seen = new Set<string>();
    const issues: EnvIssue[] = [];
    for (const issue of result.error.issues) {
      const variable = String(issue.path[0]) as Variable;
      if (seen.has(variable)) continue;
      seen.add(variable);
      issues.push({
        variable,
        problem: input[variable] === undefined ? 'is required' : EXPECTATIONS[variable],
      });
    }
    throw new EnvValidationError(issues);
  }

  const env = result.data;
  return {
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    databaseUrl: env.DATABASE_URL,
    apiHost: env.API_HOST,
    apiPort: env.API_PORT,
    webOrigin: env.WEB_ORIGIN,
    aiMonthlyHardLimitUsd: env.AI_MONTHLY_HARD_LIMIT_USD,
    rateLimitMax: env.RATE_LIMIT_MAX,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
    readinessTimeoutMs: env.READINESS_TIMEOUT_MS,
    workerHeartbeatCron: env.WORKER_HEARTBEAT_CRON,
  };
}
