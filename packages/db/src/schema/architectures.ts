import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt } from './columns';
import { projects } from './projects';
import { workspaces } from './workspaces';

/**
 * One architecture option of a project, in a numbered generation (each "design options" run).
 * Old generations stay; the graph lives in nodes and edges.
 */
export const architectures = pgTable(
  'architectures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').notNull(),
    briefVersion: integer('brief_version').notNull(),
    generation: integer('generation').notNull(),
    position: integer('position').notNull(),
    option: jsonb('option').notNull(),
    assumptions: jsonb('assumptions').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [
    foreignKey({
      name: 'architectures_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
    unique('architectures_id_workspace_unique').on(table.id, table.workspaceId),
    unique('architectures_generation_position_unique').on(
      table.projectId,
      table.generation,
      table.position,
    ),
    index('architectures_project_generation_idx').on(table.projectId, table.generation),
  ],
);

export const architectureNodes = pgTable(
  'architecture_nodes',
  {
    architectureId: uuid('architecture_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    kind: text('kind', { enum: ['app', 'component', 'model', 'provider'] }).notNull(),
    label: text('label').notNull(),
    monthlyUsd: numeric('monthly_usd', { precision: 18, scale: 9 }),
  },
  (table) => [
    primaryKey({ columns: [table.architectureId, table.key] }),
    foreignKey({
      name: 'architecture_nodes_architecture_workspace_fk',
      columns: [table.architectureId, table.workspaceId],
      foreignColumns: [architectures.id, architectures.workspaceId],
    }).onDelete('cascade'),
    check(
      'architecture_nodes_kind_check',
      sql`${table.kind} in ('app', 'component', 'model', 'provider')`,
    ),
  ],
);

export const architectureEdges = pgTable(
  'architecture_edges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    architectureId: uuid('architecture_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    fromKey: text('from_key').notNull(),
    toKey: text('to_key').notNull(),
    kind: text('kind', { enum: ['depends_on', 'calls', 'costs_through'] }).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'architecture_edges_architecture_workspace_fk',
      columns: [table.architectureId, table.workspaceId],
      foreignColumns: [architectures.id, architectures.workspaceId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'architecture_edges_from_fk',
      columns: [table.architectureId, table.fromKey],
      foreignColumns: [architectureNodes.architectureId, architectureNodes.key],
    }).onDelete('cascade'),
    foreignKey({
      name: 'architecture_edges_to_fk',
      columns: [table.architectureId, table.toKey],
      foreignColumns: [architectureNodes.architectureId, architectureNodes.key],
    }).onDelete('cascade'),
    index('architecture_edges_to_idx').on(table.architectureId, table.toKey),
    check(
      'architecture_edges_kind_check',
      sql`${table.kind} in ('depends_on', 'calls', 'costs_through')`,
    ),
  ],
);
