import { EnvValidationError, loadServerEnv, type ServerEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import {
  createDevMailbox,
  createDisabledMailer,
  createResendMailer,
  type Mailer,
} from '@omniop/mail';
import { createLogger } from '@omniop/observability';
import { createFakeProvider, createGeminiProvider, type ModelProvider } from '@omniop/providers';
import packageJson from '../package.json' with { type: 'json' };
import { buildApp } from './app';
import { fakeDraft, fakeExtraction } from './fake-extraction';
import { createPgRateCounter } from './plugins/rate-store';
import { databaseReadinessChecks } from './readiness';

function loadEnvOrExit(): ServerEnv {
  try {
    // The API holds people's own provider keys: production must not start without the master key.
    return loadServerEnv(process.env, { requireKeyEncryptionKey: true });
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

const env = loadEnvOrExit();

function mailerFor(config: ServerEnv): Mailer {
  if (config.mailTransport === 'dev') return createDevMailbox();
  if (config.mailTransport === 'resend' && config.resend) {
    return createResendMailer({ apiKey: config.resend.apiKey, from: config.resend.from });
  }
  return createDisabledMailer();
}
const logger = createLogger({ name: 'api', level: env.logLevel });
const database = createDatabase(env.databaseUrl, {
  connectionTimeoutMs: env.databaseConnectTimeoutMs,
  statementTimeoutMs: env.databaseStatementTimeoutMs,
  idleInTransactionTimeoutMs: 60_000,
  onPoolError: (error) => logger.error({ err: error }, 'database pool error'),
});
/** Configuration only accepts the fake provider in development and tests. */
function chatProvider(): ModelProvider | null {
  if (env.aiProvider === 'fake') {
    // Word by word with a visible pause, so streaming, Stop and the proxy can be seen working.
    return createFakeProvider({
      delayMs: 250,
      script: (request) => {
        const last = request.turns.filter((turn) => turn.role === 'user').at(-1)?.text ?? '';
        if (request.responseFormat === 'json') {
          return { deltas: [last.includes('<brief>') ? fakeDraft(last) : fakeExtraction(last)] };
        }
        return { deltas: `You said: ${last}`.split(/(?<= )/) };
      },
    });
  }
  return env.geminiApiKey ? createGeminiProvider({ apiKey: env.geminiApiKey }) : null;
}

const app = await buildApp({
  env,
  logger,
  version: packageJson.version,
  readinessChecks: databaseReadinessChecks(database.pool),
  db: database.db,
  // Configuration guarantees `dev` never reaches production.
  mailer: mailerFor(env),
  provider: chatProvider(),
  // Runs left by a stopped or crashed instance resume here (KI-55). Only while one is unfinished:
  // otherwise the database is left to rest (KI-131).
  resumeRunsEveryMs: 5_000,
  ...(env.rateLimitStore === 'postgres' ? { rateCounter: createPgRateCounter(database.pool) } : {}),
  // People's own keys run on the real SDKs; development and tests use an echoing fake.
  ...(env.aiProvider === 'fake'
    ? {
        byokProvider: () =>
          createFakeProvider({
            delayMs: 50,
            script: (request) => ({
              // Asked for JSON (a suggested instruction), the fake answers in that shape.
              deltas: [
                request.responseFormat === 'json'
                  ? JSON.stringify({
                      instructions: 'Answer in one short sentence and name the country.',
                      why: 'The stand-in AI always suggests this instruction.',
                    })
                  : `Fake reply to: ${request.turns.at(-1)?.text ?? ''}`,
              ],
            }),
          }),
      }
    : {}),
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  try {
    await app.close();
    await database.close();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'shutdown failed');
    process.exit(1);
  }
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));

try {
  await app.listen({ host: env.apiHost, port: env.apiPort });
} catch (error) {
  logger.error({ err: error }, 'api failed to start');
  await database.close();
  process.exit(1);
}
