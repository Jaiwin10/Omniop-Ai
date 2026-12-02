import type { DraftResponse } from '@omniop/contracts';
import { type Database, drafts } from '@omniop/db';
import { and, eq } from 'drizzle-orm';

// Every function takes the workspace explicitly: drafts are never read or written across workspaces.

export async function getDraft(
  db: Database,
  input: { workspaceId: string; key: string },
): Promise<DraftResponse> {
  const [row] = await db
    .select({ text: drafts.text, updatedAt: drafts.updatedAt })
    .from(drafts)
    .where(and(eq(drafts.workspaceId, input.workspaceId), eq(drafts.key, input.key)))
    .limit(1);
  return { key: input.key, text: row?.text ?? '', updatedAt: row?.updatedAt.toISOString() ?? null };
}

export async function putDraft(
  db: Database,
  input: { workspaceId: string; key: string; text: string; userId: string; now: Date },
): Promise<DraftResponse> {
  await db
    .insert(drafts)
    .values({
      workspaceId: input.workspaceId,
      key: input.key,
      text: input.text,
      updatedAt: input.now,
      updatedBy: input.userId,
    })
    .onConflictDoUpdate({
      target: [drafts.workspaceId, drafts.key],
      set: { text: input.text, updatedAt: input.now, updatedBy: input.userId },
    });
  return { key: input.key, text: input.text, updatedAt: input.now.toISOString() };
}
