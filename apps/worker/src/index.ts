import { EnvValidationError, loadServerEnv, type ServerEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { createLogger } from '@omniop/observability';
import { applyVerifiedValues, ingestAll, refreshRates, VERIFIED_VALUES } from '@omniop/registry';
import { checkWatches } from '@omniop/watch';
import { startWorker } from './worker';

function loadEnvOrExit(): ServerEnv {
  try {
    return loadServerEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

const env = loadEnvOrExit();
const logger = createLogger({ name: 'worker', level: env.logLevel });

// Registry ingestion writes in large statements, so the worker allows longer ones than the API.
const WORKER_STATEMENT_TIMEOUT_MS = 10 * 60_000;
const database = createDatabase(env.databaseUrl, {
  connectionTimeoutMs: env.databaseConnectTimeoutMs,
  statementTimeoutMs: Math.max(env.databaseStatementTimeoutMs, WORKER_STATEMENT_TIMEOUT_MS),
  idleInTransactionTimeoutMs: 60_000,
  onPoolError: (error) => logger.error({ err: error }, 'database pool error'),
});

let worker: Awaited<ReturnType<typeof startWorker>>;
try {
  worker = await startWorker({
    databaseUrl: env.databaseUrl,
    logger,
    heartbeatCron: env.workerHeartbeatCron,
    registryCron: env.registryIngestCron,
    ingest: () => ingestAll(database.db),
    afterIngest: async () => {
      // Checked prices first (ADR-045), so Stack Watch compares settled values.
      const verified = await applyVerifiedValues(database.db, VERIFIED_VALUES, new Date());
      logger.info(verified, 'checked values applied');
      logger.info(await refreshRates(database.db, new Date()), 'exchange rates refreshed');
      return checkWatches(database.db, new Date());
    },
  });
} catch (error) {
  logger.error({ err: error }, 'worker failed to start');
  process.exit(1);
}

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, 'shutting down');
  try {
    await worker.stop();
    await database.close();
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, 'shutdown failed');
    process.exit(1);
  }
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
