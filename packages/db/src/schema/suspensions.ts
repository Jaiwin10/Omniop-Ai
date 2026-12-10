import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt } from './columns';

/** People an admin has suspended: they cannot sign in and their sessions are ended. */
export const userSuspensions = pgTable('user_suspensions', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  suspendedBy: uuid('suspended_by').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason'),
  createdAt: createdAt(),
});
