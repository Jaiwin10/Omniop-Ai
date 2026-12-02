import { type Database, invites, users, verifications, waitlistEntries } from '@omniop/db';
import { eq, sql } from 'drizzle-orm';

/** Deleting an account needs a sign-in from the last ten minutes. */
export const FRESH_SESSION_MS = 10 * 60 * 1000;

/**
 * Removes the person and everything that is only theirs, in one transaction: workspaces nobody
 * else belongs to (with their drafts), their waitlist entry and invites, unused sign-in codes
 * keyed by their address, then the account itself (sessions, sign-in methods, memberships,
 * privacy settings and consent history cascade). Invites they sent to others are kept.
 */
export async function deleteAccount(
  db: Database,
  input: { userId: string; email: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`
      delete from workspaces w
      where exists (select 1 from workspace_members m where m.workspace_id = w.id and m.user_id = ${input.userId})
        and not exists (select 1 from workspace_members m where m.workspace_id = w.id and m.user_id <> ${input.userId})`);
    await tx.delete(waitlistEntries).where(eq(waitlistEntries.email, input.email));
    await tx.delete(invites).where(eq(invites.email, input.email));
    await tx
      .delete(verifications)
      .where(sql`position(${input.email} in lower(${verifications.identifier})) > 0`);
    await tx.delete(users).where(eq(users.id, input.userId));
  });
}
