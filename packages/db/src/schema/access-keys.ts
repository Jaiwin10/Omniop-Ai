import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt } from './columns';

/**
 * Personal access keys that let a person's coding tools (Claude Code, Cursor, Codex) look things
 * up in Omniop. Only a SHA-256 hash of each key is kept; the key itself is shown once.
 */
export const accessKeys = pgTable(
  'access_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** The first characters of the key, so people can tell their keys apart. */
    hint: text('hint').notNull(),
    keyHash: text('key_hash').notNull(),
    createdAt: createdAt(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('access_keys_hash_idx').on(table.keyHash),
    index('access_keys_user_idx').on(table.userId).where(sql`${table.revokedAt} is null`),
  ],
);
