import { type DestinationStream, type Logger, pino } from 'pino';

/** Keys whose values must never reach logs, at the top level or one object deep. */
const SENSITIVE_KEYS = [
  'apiKey',
  'api_key',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'clientSecret',
  'authorization',
  'cookie',
  'databaseUrl',
  'DATABASE_URL',
] as const;

export const REDACT_PATHS: readonly string[] = [
  ...SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`]),
  'headers.authorization',
  'headers.cookie',
  '*.headers.authorization',
  '*.headers.cookie',
  'req.headers.authorization',
  'req.headers.cookie',
];

export type LoggerOptions = {
  /** Service name attached to every record as `service`. */
  name: string;
  level?: string;
  /** Defaults to stdout; tests pass an in-memory destination. */
  destination?: DestinationStream;
};

export type { Logger };

/**
 * Requests are logged as method and path only. Query strings can carry email addresses, OAuth
 * codes or other one-time values, and headers are not needed to investigate a request.
 */
function serializeRequest(req: { method?: string; url?: string }) {
  return { method: req.method, url: req.url?.split('?')[0] };
}

export function createLogger(options: LoggerOptions): Logger {
  return pino(
    {
      level: options.level ?? 'info',
      base: { service: options.name },
      timestamp: pino.stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      redact: { paths: [...REDACT_PATHS], censor: '[redacted]' },
      serializers: { req: serializeRequest },
    },
    options.destination,
  );
}

/** Replaces the password in a `scheme://user:password@host/...` connection string with `***`. */
export function redactConnectionString(url: string): string {
  return url.replace(/^([a-z][a-z0-9+.-]*:\/\/[^:/?#@]*):[^@/?#]*@/i, '$1:***@');
}
