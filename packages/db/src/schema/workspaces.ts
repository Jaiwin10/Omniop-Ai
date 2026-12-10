import { sql } from 'drizzle-orm';
import { check, index, pgTable, primaryKey, text, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt, updatedAt } from './columns';

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['personal', 'team'] })
      .notNull()
      .default('personal'),
    /** The plan the workspace is on (see PLANS in contracts). Everyone is on the beta plan for now. */
    plan: text('plan').notNull().default('beta'),
    createdAt: createdAt(),
  },
  (table) => [check('workspaces_kind_check', sql`${table.kind} in ('personal', 'team')`)],
);

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'member'] }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('workspace_members_user_id_idx').on(table.userId),
    check('workspace_members_role_check', sql`${table.role} in ('owner', 'member')`),
  ],
);

/** Unsent text (e.g. the welcome prompt), kept per workspace so it follows the person. */
export const drafts = pgTable(
  'drafts',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    text: text('text').notNull(),
    updatedAt: updatedAt(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.key] }),
    check('drafts_key_check', sql`${table.key} ~ '^[a-z0-9-]{1,40}$'`),
    check('drafts_text_length', sql`char_length(${table.text}) <= 20000`),
  ],
);
