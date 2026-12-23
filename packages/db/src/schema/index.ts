// Drizzle table definitions. Tables arrive with the slices that own them; each change ships with
// a migration. Every table is global by design or carries a workspace_id (see the schema test).
export * from './access';
export * from './access-keys';
export * from './ai';
export * from './architectures';
export * from './auth';
export * from './chat';
export * from './economics';
export * from './exchange-rates';
export * from './feedback';
export * from './handoffs';
export * from './privacy';
export * from './projects';
export * from './prooflab';
export * from './rate-limits';
export * from './registry';
export * from './suspensions';
export * from './twins';
export * from './watches';
export * from './workspaces';
