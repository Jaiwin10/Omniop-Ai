import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { conversations } from './chat';
import { createdAt, updatedAt } from './columns';
import { workspaces } from './workspaces';

/** A product someone wants to build, with a versioned, validated brief. */
export const projects = pgTable(
  'projects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull(),
    conversationId: uuid('conversation_id').references(() => conversations.id, {
      onDelete: 'set null',
    }),
    status: text('status', { enum: ['draft', 'confirmed'] })
      .notNull()
      .default('draft'),
    /**
     * The model the person chose after testing it on their own examples in ProofLab, with the run
     * it came from and what it scored; the plan adds an option that uses it. Null until chosen.
     */
    preferredModel: jsonb('preferred_model'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('projects_id_workspace_unique').on(table.id, table.workspaceId),
    index('projects_workspace_updated_idx').on(table.workspaceId, table.updatedAt),
    check('projects_title_length', sql`char_length(${table.title}) between 1 and 120`),
    check('projects_description_length', sql`char_length(${table.description}) <= 20000`),
    check('projects_status_check', sql`${table.status} in ('draft', 'confirmed')`),
  ],
);

/** Every version of a project's brief; nothing is overwritten. */
export const projectBriefs = pgTable(
  'project_briefs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    brief: jsonb('brief').notNull(),
    source: text('source', { enum: ['extracted', 'answered', 'edited'] }).notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'project_briefs_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
    unique('project_briefs_version_unique').on(table.projectId, table.version),
    check(
      'project_briefs_source_check',
      sql`${table.source} in ('extracted', 'answered', 'edited')`,
    ),
  ],
);
