import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

/**
 * Shared rate-limit counters (KI-13, KI-21), so several API instances enforce one limit. Keys are
 * hashed session cookies or client addresses with a route or auth path, never raw tokens. Rows are
 * fixed windows that end at `reset_at`; expired rows are pruned by the API.
 */
export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    count: integer('count').notNull(),
    resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('rate_limits_reset_at_idx').on(table.resetAt)],
);
