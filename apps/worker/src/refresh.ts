// Hosting in one container has no worker of its own, so scripts/start-free.sh runs this shortly
// after each start and every few hours after that: if the model catalog is older than 20 hours it is refreshed, checked
// values are applied and watched options re-checked. Never fails the service: it logs and exits.
//   node apps/worker/dist/refresh.js
import { EnvValidationError, loadDatabaseEnv } from '@omniop/config';
import { createDatabase, registryRuns } from '@omniop/db';
import { createLogger } from '@omniop/observability';
import { applyVerifiedValues, ingestAll, refreshRates, VERIFIED_VALUES } from '@omniop/registry';
import { checkWatches } from '@omniop/watch';
import { eq, max } from 'drizzle-orm';
import { catalogIsStale } from './jobs/freshness';

let env: ReturnType<typeof loadDatabaseEnv>;
try {
  env = loadDatabaseEnv();
} catch (error) {
  console.error(error instanceof EnvValidationError ? error.message : 'Invalid configuration.');
  process.exit(0);
}
const logger = createLogger({ name: 'refresh', level: env.logLevel });
const database = createDatabase(env.databaseUrl, { max: 2 });
try {
  const [latest] = await database.db
    .select({ at: max(registryRuns.finishedAt) })
    .from(registryRuns)
    .where(eq(registryRuns.status, 'succeeded'));
  if (!catalogIsStale(latest?.at ?? null, new Date())) {
    logger.info('catalog is fresh; nothing to do');
  } else {
    for (const outcome of await ingestAll(database.db)) {
      if (outcome.status === 'succeeded')
        logger.info({ source: outcome.sourceId }, 'catalog source ingested');
      else
        logger.warn({ source: outcome.sourceId, reason: outcome.reason }, 'catalog source failed');
    }
    logger.info(
      await applyVerifiedValues(database.db, VERIFIED_VALUES, new Date()),
      'checked values applied',
    );
    logger.info(await checkWatches(database.db, new Date()), 'watched options re-checked');
    logger.info(await refreshRates(database.db, new Date()), 'exchange rates refreshed');
  }
} catch (error) {
  logger.warn({ err: error }, 'catalog refresh failed; will try again in a few hours');
} finally {
  await database.close();
}
