import { fileURLToPath } from 'node:url';
import { EnvValidationError, loadDatabaseEnv } from '@omniop/config';
import { runMigrations } from '@omniop/db';

/**
 * Applies database migrations from the API image before a deploy (Render's pre-deploy command):
 *   node dist/migrate.js
 * The image carries the migration files next to dist/. Safe to run twice or concurrently.
 */
const folder =
  process.env.MIGRATIONS_FOLDER ?? fileURLToPath(new URL('../migrations', import.meta.url));
try {
  const env = loadDatabaseEnv();
  await runMigrations(env.databaseUrl, folder);
  console.log('Migrations applied.');
} catch (error) {
  console.error(error instanceof EnvValidationError ? error.message : 'Migrations failed.');
  process.exitCode = 1;
}
