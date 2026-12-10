import { foreignKey, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { architectures } from './architectures';
import { users } from './auth';
import { createdAt } from './columns';
import { projects } from './projects';
import { workspaces } from './workspaces';

/** The architecture option a project watches, with the catalog facts saved when watching began. */
export const watches = pgTable(
  'watches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').notNull(),
    architectureId: uuid('architecture_id').notNull(),
    baseline: jsonb('baseline').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    checkedAt: timestamp('checked_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'watches_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'watches_architecture_workspace_fk',
      columns: [table.architectureId, table.workspaceId],
      foreignColumns: [architectures.id, architectures.workspaceId],
    }).onDelete('cascade'),
    unique('watches_one_per_project').on(table.projectId),
    unique('watches_id_workspace_unique').on(table.id, table.workspaceId),
  ],
);

/** A change that touched a watched option. Kept as history once resolved. */
export const watchAlerts = pgTable(
  'watch_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    watchId: uuid('watch_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    change: jsonb('change').notNull(),
    createdAt: createdAt(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'watch_alerts_watch_workspace_fk',
      columns: [table.watchId, table.workspaceId],
      foreignColumns: [watches.id, watches.workspaceId],
    }).onDelete('cascade'),
    // The same change is raised once per watch, ever (keeping it resolves it for good).
    unique('watch_alerts_once').on(table.watchId, table.key),
  ],
);
