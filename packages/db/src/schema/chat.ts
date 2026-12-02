import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { aiSpendLedger } from './ai';
import { users } from './auth';
import { createdAt, updatedAt } from './columns';
import { workspaces } from './workspaces';

// Conversations belong to a workspace. Composite foreign keys tie every message and every piece
// of feedback to the workspace of its conversation, so a mix-up in code cannot cross workspaces.

export const conversations = pgTable(
  'conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique('conversations_id_workspace_unique').on(table.id, table.workspaceId),
    index('conversations_workspace_updated_idx').on(table.workspaceId, table.updatedAt),
    check('conversations_title_length', sql`char_length(${table.title}) between 1 and 120`),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Insertion order within a conversation (timestamps can tie). */
    seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity(),
    conversationId: uuid('conversation_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['user', 'assistant'] }).notNull(),
    content: text('content').notNull(),
    status: text('status', {
      enum: ['complete', 'streaming', 'stopped', 'failed', 'refused'],
    }).notNull(),
    providerId: text('provider_id'),
    modelKey: text('model_key'),
    errorCode: text('error_code'),
    spendId: uuid('spend_id').references(() => aiSpendLedger.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: 'messages_conversation_workspace_fk',
      columns: [table.conversationId, table.workspaceId],
      foreignColumns: [conversations.id, conversations.workspaceId],
    }).onDelete('cascade'),
    unique('messages_id_workspace_unique').on(table.id, table.workspaceId),
    index('messages_conversation_seq_idx').on(table.conversationId, table.seq),
    index('messages_content_search_idx').using('gin', sql`to_tsvector('simple', ${table.content})`),
    check('messages_role_check', sql`${table.role} in ('user', 'assistant')`),
    check(
      'messages_status_check',
      sql`${table.status} in ('complete', 'streaming', 'stopped', 'failed', 'refused')`,
    ),
    check('messages_content_length', sql`char_length(${table.content}) <= 100000`),
  ],
);

export const messageFeedback = pgTable(
  'message_feedback',
  {
    messageId: uuid('message_id').notNull(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    rating: text('rating', { enum: ['up', 'down'] }).notNull(),
    comment: text('comment'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.messageId] }),
    foreignKey({
      name: 'message_feedback_message_workspace_fk',
      columns: [table.messageId, table.workspaceId],
      foreignColumns: [messages.id, messages.workspaceId],
    }).onDelete('cascade'),
    check('message_feedback_rating_check', sql`${table.rating} in ('up', 'down')`),
    check('message_feedback_comment_length', sql`char_length(${table.comment}) <= 1000`),
  ],
);
