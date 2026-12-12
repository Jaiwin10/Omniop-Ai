// Render's pre-deploy step for the worker: `node dist/predeploy.js`.
// 1. Applies database migrations (safe alongside the API's own pre-deploy migration: one lock).
// 2. Refreshes the model catalog and applies checked values, so a new deployment is never empty.
// A catalog source being down does not block the deploy; a failed migration does.
import { fileURLToPath } from 'node:url';
import { EnvValidationError, loadDatabaseEnv } from '@omniop/config';
import { createDatabase, runMigrations } from '@omniop/db';
import { createLogger } from '@omniop/observability';
import { applyVerifiedValues, ingestAll, refreshRates, VERIFIED_VALUES } from '@omniop/registry';

let env: ReturnType<typeof loadDatabaseEnv>;
try {
  env = loadDatabaseEnv();
} catch (error) {
  console.error(error instanceof EnvValidationError ? error.message : 'Invalid configuration.');
  process.exit(1);
}
const logger = createLogger({ name: 'predeploy', level: env.logLevel });
const folder =
  process.env.MIGRATIONS_FOLDER ?? fileURLToPath(new URL('../migrations', import.meta.url));

try {
  await runMigrations(env.databaseUrl, folder);
  logger.info('migrations applied');
} catch (error) {
  logger.error({ err: error }, 'migrations failed');
  process.exit(1);
}

const database = createDatabase(env.databaseUrl, { max: 2 });
try {
  for (const outcome of await ingestAll(database.db)) {
    if (outcome.status === 'succeeded')
      logger.info({ source: outcome.sourceId }, 'catalog source ingested');
    else
      logger.warn(
        { source: outcome.sourceId, reason: outcome.reason },
        'catalog source failed; deploy continues',
      );
  }
  logger.info(
    await applyVerifiedValues(database.db, VERIFIED_VALUES, new Date()),
    'checked values applied',
  );
  logger.info(await refreshRates(database.db, new Date()), 'exchange rates refreshed');
} catch (error) {
  logger.warn({ err: error }, 'catalog refresh failed; deploy continues');
} finally {
  await database.close();
}
