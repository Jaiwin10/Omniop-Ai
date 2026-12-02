import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt, updatedAt } from './columns';

/** Current choices. A missing row means the defaults: learning from usage is off. */
export const privacySettings = pgTable('privacy_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  usageLearning: boolean('usage_learning').notNull().default(false),
  updatedAt: updatedAt(),
});

/** Append-only record of consent changes, so a choice can be shown and proven later. */
export const consentEvents = pgTable(
  'consent_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['usage_learning'] }).notNull(),
    granted: boolean('granted').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index('consent_events_user_id_idx').on(table.userId),
    check('consent_events_kind_check', sql`${table.kind} in ('usage_learning')`),
  ],
);
