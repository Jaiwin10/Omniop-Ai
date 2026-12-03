// Rebuilds the registry's current values from its observations: `pnpm registry:refresh`.
// Runs also refresh what they touch; this is for a new field, a fix or a fresh database.
import { loadDatabaseEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { createLogger } from '@omniop/observability';
import { refreshCurrent } from '@omniop/registry';

const env = loadDatabaseEnv();
const logger = createLogger({ name: 'registry', level: env.logLevel });
const database = createDatabase(env.databaseUrl, { max: 2 });
try {
  const started = Date.now();
  const rows = await refreshCurrent(database.db, 'all', new Date());
  logger.info({ rows, ms: Date.now() - started }, 'current values rebuilt');
} finally {
  await database.close();
}
