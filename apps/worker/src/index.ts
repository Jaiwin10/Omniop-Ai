import { EnvValidationError, loadServerEnv, type ServerEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { createLogger } from '@omniop/observability';
import { applyVerifiedValues, ingestAll, VERIFIED_PRICES } from '@omniop/registry';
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

const database = createDatabase(env.databaseUrl, {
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
      const verified = await applyVerifiedValues(database.db, VERIFIED_PRICES, new Date());
      logger.info(verified, 'checked prices applied');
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
