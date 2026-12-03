import { foreignKey, jsonb, pgTable, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { updatedAt } from './columns';
import { projects } from './projects';
import { workspaces } from './workspaces';

/** A project's own business figures (price, fees, hosting), entered by its people. One row each. */
export const projectEconomics = pgTable(
  'project_economics',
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
      name: 'project_economics_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
  ],
);
