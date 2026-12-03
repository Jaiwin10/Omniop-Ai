import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt } from './columns';

// The registry: public market facts. Every value is an observation from a named source with the
// dates it was first seen and last confirmed. History is never overwritten.

const at = (name: string) => timestamp(name, { withTimezone: true });

export const registrySources = pgTable(
  'registry_sources',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    url: text('url').notNull(),
    licence: text('licence').notNull(),
    kind: text('kind', { enum: ['catalog', 'manual'] }).notNull(),
  },
  (table) => [check('registry_sources_kind_check', sql`${table.kind} in ('catalog', 'manual')`)],
);

export const registryProviders = pgTable('registry_providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  docsUrl: text('docs_url'),
  createdAt: createdAt(),
});

/** A provider's model as it can be bought: the unit everything else is observed on. */
export const registryOfferings = pgTable(
  'registry_offerings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    providerId: text('provider_id')
      .notNull()
      .references(() => registryProviders.id, { onDelete: 'cascade' }),
    modelKey: text('model_key').notNull(),
    displayName: text('display_name').notNull(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex('registry_offerings_identity').on(table.providerId, table.modelKey)],
);

export const registryRuns = pgTable(
  'registry_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceId: text('source_id')
      .notNull()
      .references(() => registrySources.id),
    startedAt: at('started_at').notNull().defaultNow(),
    finishedAt: at('finished_at'),
    status: text('status', { enum: ['running', 'succeeded', 'failed'] })
      .notNull()
      .default('running'),
    contentSha256: text('content_sha256'),
    counts: jsonb('counts').$type<Record<string, number>>(),
    error: text('error'),
  },
  (table) => [
    index('registry_runs_source_started').on(table.sourceId, table.startedAt),
    check('registry_runs_status_check', sql`${table.status} in ('running', 'succeeded', 'failed')`),
  ],
);

export const registryObservations = pgTable(
  'registry_observations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offeringId: uuid('offering_id')
      .notNull()
      .references(() => registryOfferings.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    sourceId: text('source_id')
      .notNull()
      .references(() => registrySources.id),
    value: text('value').notNull(),
    runId: uuid('run_id').references(() => registryRuns.id, { onDelete: 'set null' }),
    firstSeenAt: at('first_seen_at').notNull().defaultNow(),
    lastConfirmedAt: at('last_confirmed_at').notNull().defaultNow(),
    /** Set for admin-verified values, with the official page that shows them. */
    verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
    evidenceUrl: text('evidence_url'),
  },
  (table) => [
    index('registry_observations_current').on(
      table.offeringId,
      table.field,
      table.sourceId,
      table.firstSeenAt.desc(),
    ),
  ],
);

export const registryDisputes = pgTable(
  'registry_disputes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    offeringId: uuid('offering_id')
      .notNull()
      .references(() => registryOfferings.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    status: text('status', { enum: ['open', 'resolved'] })
      .notNull()
      .default('open'),
    /** The disagreeing values, one per source: [{ sourceId, value }]. */
    values: jsonb('values').$type<{ sourceId: string; value: string }[]>().notNull(),
    openedAt: at('opened_at').notNull().defaultNow(),
    updatedAt: at('updated_at').notNull().defaultNow(),
    resolvedAt: at('resolved_at'),
    resolvedBy: uuid('resolved_by').references(() => users.id, { onDelete: 'set null' }),
    resolutionNote: text('resolution_note'),
  },
  (table) => [
    uniqueIndex('registry_disputes_one_open')
      .on(table.offeringId, table.field)
      .where(sql`${table.status} = 'open'`),
    check('registry_disputes_status_check', sql`${table.status} in ('open', 'resolved')`),
  ],
);

/**
 * Derived, rebuildable: each offering's resolved value per field (from its latest observations),
 * so the explorer can filter and sort in SQL. `number` is set for prices and token counts only
 * when the value is usable (verified, agreed or single-source); disputed and unknown stay null.
 */
export const registryCurrent = pgTable(
  'registry_current',
  {
    offeringId: uuid('offering_id')
      .notNull()
      .references(() => registryOfferings.id, { onDelete: 'cascade' }),
    field: text('field').notNull(),
    value: text('value'),
    number: numeric('number'),
    status: text('status', {
      enum: ['verified', 'agreed', 'single-source', 'disputed', 'unknown'],
    }).notNull(),
    lastConfirmedAt: at('last_confirmed_at').notNull(),
    sources: integer('sources').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.offeringId, table.field] }),
    index('registry_current_field_number_idx').on(table.field, table.number),
    index('registry_current_field_value_idx').on(table.field, table.value),
  ],
);
