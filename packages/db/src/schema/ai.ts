import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt, updatedAt } from './columns';
import { workspaces } from './workspaces';

const usd = (name: string) => numeric(name, { precision: 18, scale: 9 });

/**
 * Every AI call Omniop pays for: reserved at its worst case before the call, settled with the
 * real cost after it. Rows outlive accounts so deleting one never refunds the monthly cap.
 * Holds no prompts or replies.
 */
export const aiSpendLedger = pgTable(
  'ai_spend_ledger',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'set null' }),
    workflow: text('workflow').notNull(),
    providerId: text('provider_id').notNull(),
    modelKey: text('model_key').notNull(),
    status: text('status', { enum: ['reserved', 'settled', 'failed'] })
      .notNull()
      .default('reserved'),
    reservedUsd: usd('reserved_usd').notNull(),
    actualUsd: usd('actual_usd'),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    cachedInputTokens: integer('cached_input_tokens'),
    estimated: boolean('estimated').notNull().default(false),
    price: jsonb('price').notNull(),
    createdAt: createdAt(),
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ai_spend_ledger_status_check',
      sql`${table.status} in ('reserved', 'settled', 'failed')`,
    ),
    index('ai_spend_ledger_created_idx').on(table.createdAt),
    index('ai_spend_ledger_user_created_idx').on(table.userId, table.createdAt),
  ],
);

/** Operator settings that change without a deploy (e.g. `ai.paused`). */
export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: updatedAt(),
});
