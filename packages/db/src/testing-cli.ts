// Test-only: `pnpm --filter @omniop/db reset-registry:test` empties the registry tables of a
// *_test database (used to seed end-to-end tests). Refuses any other database.
import { loadDatabaseEnv } from '@omniop/config';
import { resetRegistryTables } from './testing';

await resetRegistryTables(loadDatabaseEnv().databaseUrl);
