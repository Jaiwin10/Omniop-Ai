import type { InviteStatus, InviteView } from '@omniop/contracts';
import { type Database, invites, waitlistEntries } from '@omniop/db';
import { and, desc, eq, isNull } from 'drizzle-orm';

export const INVITE_LIFETIME_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const UNIQUE_VIOLATION = '23505';

type InviteState = { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date };
type InviteRow = typeof invites.$inferSelect;

/** Used wins over revoked, revoked over expired. */
export function inviteStatus(invite: InviteState, now: Date): InviteStatus {
  if (invite.acceptedAt) return 'accepted';
  if (invite.revokedAt) return 'revoked';
  return invite.expiresAt > now ? 'pending' : 'expired';
}

const toView = (row: InviteRow, now: Date): InviteView => ({
  id: row.id,
  email: row.email,
  status: inviteStatus(row, now),
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt.toISOString(),
});

export async function listInvites(db: Database, now: Date): Promise<InviteView[]> {
  const rows = await db.select().from(invites).orderBy(desc(invites.createdAt));
  return rows.map((row) => toView(row, now));
}

/**
 * One open invite per address: an open one is returned (renewed if it has lapsed), otherwise a
 * new one is created. Marks the address's waitlist entry as invited.
 */
export async function createOrRenewInvite(
  db: Database,
  input: { email: string; invitedBy: string; now: Date },
): Promise<{ invite: InviteView; created: boolean }> {
  const expiresAt = new Date(input.now.getTime() + INVITE_LIFETIME_DAYS * DAY_MS);
  const attempt = () =>
    db.transaction(async (tx) => {
      const [open] = await tx
        .select()
        .from(invites)
        .where(
          and(
            eq(invites.email, input.email),
            isNull(invites.acceptedAt),
            isNull(invites.revokedAt),
          ),
        )
        .limit(1)
        .for('update');
      let row = open;
      if (open && open.expiresAt <= input.now) {
        [row] = await tx
          .update(invites)
          .set({ expiresAt })
          .where(eq(invites.id, open.id))
          .returning();
      } else if (!open) {
        [row] = await tx
          .insert(invites)
          .values({ email: input.email, invitedBy: input.invitedBy, expiresAt })
          .returning();
      }
      if (!row) throw new Error('invite was not saved');
      await tx
        .update(waitlistEntries)
        .set({ invitedAt: input.now })
        .where(and(eq(waitlistEntries.email, input.email), isNull(waitlistEntries.invitedAt)));
      return { invite: toView(row, input.now), created: !open };
    });
  try {
    return await attempt();
  } catch (error) {
    // Two admins inviting the same address at once: the second sees the first's invite.
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) return attempt();
    throw error;
  }
}

export async function revokeInvite(
  db: Database,
  id: string,
  now: Date,
): Promise<'revoked' | 'not_found' | 'already_used'> {
  const [row] = await db.select().from(invites).where(eq(invites.id, id)).limit(1);
  if (!row) return 'not_found';
  if (row.acceptedAt) return 'already_used';
  if (!row.revokedAt) await db.update(invites).set({ revokedAt: now }).where(eq(invites.id, id));
  return 'revoked';
}
