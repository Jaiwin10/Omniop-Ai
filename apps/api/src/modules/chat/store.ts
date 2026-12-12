import type { ChatMessage, ConversationSummary, MessageStatus } from '@omniop/contracts';
import { conversations, type Database, messageFeedback, messages } from '@omniop/db';
import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';

// Every function takes the workspace from the caller's session and never reads across
// workspaces; the schema's composite foreign keys enforce the same rule in the database.

/**
 * A reply still marked streaming this long after its last save was cut off (e.g. the server
 * restarted). Streaming replies save their text every few seconds, so a live one never gets here.
 */
export const INTERRUPTED_AFTER_MS = 2 * 60_000;

type MessageRow = typeof messages.$inferSelect;
type ConversationRow = typeof conversations.$inferSelect;

export const summaryOf = (row: ConversationRow): ConversationSummary => ({
  id: row.id,
  title: row.title,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export function messageView(
  row: MessageRow,
  feedback: ChatMessage['feedback'] = null,
  now?: Date,
): ChatMessage {
  const interrupted =
    row.status === 'streaming' &&
    now !== undefined &&
    now.getTime() - row.updatedAt.getTime() > INTERRUPTED_AFTER_MS;
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    status: interrupted ? 'stopped' : row.status,
    errorCode: interrupted ? 'interrupted' : row.errorCode,
    model: row.providerId && row.modelKey ? `${row.providerId}/${row.modelKey}` : null,
    createdAt: row.createdAt.toISOString(),
    feedback,
  };
}

export async function createConversation(
  db: Database,
  workspaceId: string,
  userId: string,
  title: string,
): Promise<ConversationSummary> {
  const [row] = await db.insert(conversations).values({ workspaceId, userId, title }).returning();
  if (!row) throw new Error('conversation not created');
  return summaryOf(row);
}

// The cursor keeps PostgreSQL's microseconds: a JavaScript Date would round them to
// milliseconds and skip conversations updated within the same millisecond.
const exactTime = sql<string>`to_char(${conversations.updatedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const CURSOR_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listConversations(
  db: Database,
  workspaceId: string,
  input: { q?: string; limit: number; cursor?: string },
): Promise<{ conversations: ConversationSummary[]; nextCursor: string | null }> {
  const conditions = [eq(conversations.workspaceId, workspaceId)];
  if (input.q) {
    const pattern = `%${input.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const matches = or(
      sql`${conversations.title} ilike ${pattern}`,
      sql`exists (select 1 from ${messages} m where m.conversation_id = ${conversations.id}
        and m.workspace_id = ${workspaceId}
        and to_tsvector('simple', m.content) @@ websearch_to_tsquery('simple', ${input.q}))`,
    );
    if (matches) conditions.push(matches);
  }
  if (input.cursor) {
    const [at, id] = input.cursor.split('|');
    if (at && id && CURSOR_TIME.test(at) && UUID.test(id)) {
      conditions.push(
        sql`(${conversations.updatedAt}, ${conversations.id}) < (${at}::timestamptz, ${id}::uuid)`,
      );
    }
  }
  const rows = await db
    .select({ row: conversations, cursorAt: exactTime })
    .from(conversations)
    .where(and(...conditions))
    .orderBy(desc(conversations.updatedAt), desc(conversations.id))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  return {
    conversations: page.map(({ row }) => summaryOf(row)),
    nextCursor: rows.length > input.limit && last ? `${last.cursorAt}|${last.row.id}` : null,
  };
}

export async function getConversation(
  db: Database,
  workspaceId: string,
  id: string,
  now: Date,
): Promise<{ conversation: ConversationSummary; messages: ChatMessage[] } | null> {
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.workspaceId, workspaceId)));
  if (!conversation) return null;
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, id), eq(messages.workspaceId, workspaceId)))
    .orderBy(asc(messages.seq));
  const feedback = rows.length
    ? await db
        .select()
        .from(messageFeedback)
        .where(
          and(
            eq(messageFeedback.workspaceId, workspaceId),
            inArray(
              messageFeedback.messageId,
              rows.map((r) => r.id),
            ),
          ),
        )
    : [];
  const byMessage = new Map(
    feedback.map((f) => [f.messageId, { rating: f.rating, comment: f.comment }]),
  );
  return {
    conversation: summaryOf(conversation),
    messages: rows.map((row) => messageView(row, byMessage.get(row.id) ?? null, now)),
  };
}

export async function getMessage(
  db: Database,
  workspaceId: string,
  id: string,
): Promise<MessageRow | null> {
  const [row] = await db
    .select()
    .from(messages)
    .where(and(eq(messages.id, id), eq(messages.workspaceId, workspaceId)));
  return row ?? null;
}

export async function appendMessage(
  db: Database,
  workspaceId: string,
  input: {
    conversationId: string;
    role: 'user' | 'assistant';
    content: string;
    status: MessageStatus;
    providerId?: string;
    modelKey?: string;
  },
): Promise<MessageRow> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(messages)
      .values({ ...input, workspaceId })
      .returning();
    if (!row) throw new Error('message not saved');
    await tx
      .update(conversations)
      .set({ updatedAt: sql`now()` })
      .where(
        and(eq(conversations.id, input.conversationId), eq(conversations.workspaceId, workspaceId)),
      );
    return row;
  });
}

export async function updateMessage(
  db: Database,
  workspaceId: string,
  id: string,
  patch: Partial<{
    content: string;
    status: MessageStatus;
    errorCode: string | null;
    spendId: string | null;
    providerId: string;
    modelKey: string;
  }>,
): Promise<boolean> {
  const updated = await db
    .update(messages)
    .set({ ...patch, updatedAt: sql`now()` })
    .where(and(eq(messages.id, id), eq(messages.workspaceId, workspaceId)))
    .returning({ id: messages.id });
  return updated.length > 0;
}

/** Deletes the messages after `messageId` in its conversation; returns how many. */
export async function truncateAfter(
  db: Database,
  workspaceId: string,
  conversationId: string,
  messageId: string,
): Promise<number> {
  const anchor = await getMessage(db, workspaceId, messageId);
  if (!anchor || anchor.conversationId !== conversationId) return 0;
  const deleted = await db
    .delete(messages)
    .where(
      and(
        eq(messages.conversationId, conversationId),
        eq(messages.workspaceId, workspaceId),
        gt(messages.seq, anchor.seq),
      ),
    )
    .returning({ id: messages.id });
  return deleted.length;
}

export async function renameConversation(
  db: Database,
  workspaceId: string,
  id: string,
  title: string,
): Promise<boolean> {
  const updated = await db
    .update(conversations)
    .set({ title })
    .where(and(eq(conversations.id, id), eq(conversations.workspaceId, workspaceId)))
    .returning({ id: conversations.id });
  return updated.length > 0;
}

export async function deleteConversation(
  db: Database,
  workspaceId: string,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .delete(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.workspaceId, workspaceId)))
    .returning({ id: conversations.id });
  return deleted.length > 0;
}

export async function setFeedback(
  db: Database,
  workspaceId: string,
  userId: string,
  messageId: string,
  feedback: { rating: 'up' | 'down'; comment: string | null },
): Promise<boolean> {
  const message = await getMessage(db, workspaceId, messageId);
  if (!message) return false;
  await db
    .insert(messageFeedback)
    .values({ messageId, workspaceId, userId, ...feedback })
    .onConflictDoUpdate({
      target: messageFeedback.messageId,
      set: { rating: feedback.rating, comment: feedback.comment, userId },
    });
  return true;
}
