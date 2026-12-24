import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt, updatedAt } from './columns';
import { projects } from './projects';
import { workspaces } from './workspaces';

const usd = (name: string) => numeric(name, { precision: 20, scale: 9 });

/** A workspace's own provider key, envelope-encrypted (ADR-040). Never returned or exported. */
export const providerKeys = pgTable(
  'provider_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    providerId: text('provider_id').notNull(),
    label: text('label').notNull(),
    sealed: jsonb('sealed').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [
    unique('provider_keys_workspace_provider_unique').on(table.workspaceId, table.providerId),
    check(
      'provider_keys_provider_check',
      sql`${table.providerId} in ('google', 'anthropic', 'openai')`,
    ),
  ],
);

/** A project's private examples for ProofLab. One set per project. */
export const proofSets = pgTable(
  'proof_sets',
  {
    projectId: uuid('project_id').primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    taskSet: jsonb('task_set').notNull(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: 'proof_sets_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
  ],
);

/** One ProofLab run: a snapshot of what ran (cases, models, prices, limits) and how it ended. */
export const proofRuns = pgTable(
  'proof_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').notNull(),
    status: text('status').notNull(),
    stopReason: text('stop_reason'),
    instructions: text('instructions').notNull(),
    maxOutputTokens: integer('max_output_tokens').notNull(),
    cases: jsonb('cases').notNull(),
    models: jsonb('models').notNull(),
    spendLimitUsd: usd('spend_limit_usd').notNull(),
    worstCaseUsd: usd('worst_case_usd').notNull(),
    spentUsd: usd('spent_usd').notNull().default('0'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    /**
     * Which API process is executing the run, until when (KI-55). A run whose lease has lapsed
     * is picked up by any instance and resumes at its first unfinished case.
     */
    leaseOwner: text('lease_owner'),
    leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'proof_runs_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
    unique('proof_runs_id_workspace_unique').on(table.id, table.workspaceId),
    check(
      'proof_runs_status_check',
      sql`${table.status} in ('running', 'done', 'cancelled', 'stopped', 'interrupted')`,
    ),
    // One run at a time per workspace.
    uniqueIndex('proof_runs_one_running_idx')
      .on(table.workspaceId)
      .where(sql`${table.status} = 'running'`),
    index('proof_runs_project_idx').on(table.projectId, table.createdAt),
  ],
);

/** One case on one model in a run. */
export const proofResults = pgTable(
  'proof_results',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    caseId: text('case_id').notNull(),
    providerId: text('provider_id').notNull(),
    modelKey: text('model_key').notNull(),
    status: text('status').notNull().default('pending'),
    output: text('output'),
    autoPass: boolean('auto_pass'),
    reason: text('reason').notNull().default(''),
    humanPass: boolean('human_pass'),
    latencyMs: integer('latency_ms'),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    costUsd: usd('cost_usd').notNull().default('0'),
    attempts: integer('attempts').notNull().default(0),
    errorKind: text('error_kind'),
  },
  (table) => [
    foreignKey({
      name: 'proof_results_run_workspace_fk',
      columns: [table.runId, table.workspaceId],
      foreignColumns: [proofRuns.id, proofRuns.workspaceId],
    }).onDelete('cascade'),
    check(
      'proof_results_status_check',
      sql`${table.status} in ('pending', 'done', 'failed', 'skipped')`,
    ),
    index('proof_results_run_idx').on(table.runId, table.position),
  ],
);

/**
 * A session at ProofLab's counter (ADR-076): the questions a person asked, every answer and the
 * notes they taught. Seats are shuffled when it starts; who sits where stays on the server until
 * the person decides. Deciding turns it into a normal finished run.
 */
export const counterSessions = pgTable(
  'counter_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    projectId: uuid('project_id').notNull(),
    status: text('status').notNull().default('open'),
    models: jsonb('models').notNull(),
    instructions: text('instructions').notNull(),
    notes: jsonb('notes').notNull(),
    turns: jsonb('turns').notNull(),
    spendLimitUsd: usd('spend_limit_usd').notNull(),
    spentUsd: usd('spent_usd').notNull().default('0'),
    runId: uuid('run_id').references(() => proofRuns.id, { onDelete: 'set null' }),
    /** The questions and notes were added to the project's saved examples. */
    kept: boolean('kept').notNull().default(false),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: 'counter_sessions_project_workspace_fk',
      columns: [table.projectId, table.workspaceId],
      foreignColumns: [projects.id, projects.workspaceId],
    }).onDelete('cascade'),
    check('counter_sessions_status_check', sql`${table.status} in ('open', 'finished')`),
    uniqueIndex('counter_sessions_one_open_idx')
      .on(table.projectId)
      .where(sql`${table.status} = 'open'`),
    index('counter_sessions_project_idx').on(table.projectId, table.createdAt),
  ],
);
