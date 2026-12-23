import { fileURLToPath } from 'node:url';
import { EnvValidationError, loadDatabaseEnv } from '@omniop/config';
import { databaseProblem, runMigrations } from '@omniop/db';

/**
 * Applies database migrations from the API image before a deploy (Render's pre-deploy command):
 *   node dist/migrate.js
 * The image carries the migration files next to dist/. Safe to run twice or concurrently.
 *
 * Exit codes: 0 applied; 75 the database could not be reached, so nothing was tried (the free
 * start script keeps the website up and tries again); 1 anything else, which must stop a deploy.
 */
const DATABASE_AWAY = 75;
const folder =
  process.env.MIGRATIONS_FOLDER ?? fileURLToPath(new URL('../migrations', import.meta.url));
try {
  const env = loadDatabaseEnv();
  const problem = await databaseProblem(env.databaseUrl);
  if (problem) {
    console.error(`The database could not be reached: ${problem}`);
    process.exitCode = DATABASE_AWAY;
  } else {
    await runMigrations(env.databaseUrl, folder);
    console.log('Migrations applied.');
  }
} catch (error) {
  if (error instanceof EnvValidationError) {
    console.error(error.message);
  } else {
    // The reason, on one line: without it a failed start in the host's log explains nothing.
    const cause = (error as { cause?: unknown }).cause ?? error;
    const reason = cause instanceof Error ? cause.message.split('\n')[0] : 'unknown error';
    console.error(`Migrations failed: ${reason}`);
  }
  process.exitCode = 1;
}
