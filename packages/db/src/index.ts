export {
  createDatabase,
  type Database,
  type DatabaseHandle,
  type DatabaseOptions,
} from './client';
export { checkDatabase, checkVectorExtension, type Queryable } from './health';
export { defaultMigrationsFolder, runMigrations } from './migrate';
export { databaseProblem } from './probe';
export * from './schema';
