import { foreignKey, jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { updatedAt } from './columns';
import { projects } from './projects';
import { workspaces } from './workspaces';

/** A project's stress test: how its people expect the app to behave, and the limits they chose. */
export const projectTwins = pgTable(
  'project_twins',
  {
    projectId: uuid('project_id').primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    inputs: jsonb('inputs').notNull(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: 'project_twins_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
  ],
);
