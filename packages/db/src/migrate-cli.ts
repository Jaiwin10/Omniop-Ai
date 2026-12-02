import { loadDatabaseEnv } from '@omniop/config';
import { createLogger, redactConnectionString } from '@omniop/observability';
import { runMigrations } from './migrate';

// Migrations need only the database, not the app's secrets.
const env = loadDatabaseEnv();
const logger = createLogger({ name: 'migrate', level: env.logLevel });

logger.info({ target: redactConnectionString(env.databaseUrl) }, 'applying migrations');
try {
  await runMigrations(env.databaseUrl);
  logger.info('migrations applied');
} catch (error) {
  logger.error({ err: error }, 'migrations failed');
  process.exitCode = 1;
}
