import type { WaitlistEntryView } from '@omniop/contracts';
import { type Database, waitlistEntries } from '@omniop/db';
import { desc } from 'drizzle-orm';

/** Adds the address once; `created` is false when it was already listed. */
export async function joinWaitlist(
  db: Database,
  input: { email: string; note: string | null },
): Promise<{ created: boolean }> {
  const rows = await db
    .insert(waitlistEntries)
    .values({ email: input.email, note: input.note })
    .onConflictDoNothing({ target: waitlistEntries.email })
    .returning({ id: waitlistEntries.id });
  return { created: rows.length > 0 };
}

export async function listWaitlist(db: Database): Promise<WaitlistEntryView[]> {
  const rows = await db.select().from(waitlistEntries).orderBy(desc(waitlistEntries.createdAt));
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    invitedAt: row.invitedAt?.toISOString() ?? null,
  }));
}
