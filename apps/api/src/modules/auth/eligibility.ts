import type { ServerEnv } from '@omniop/config';
import { normalizeEmail } from '@omniop/contracts';
import { type Database, invites } from '@omniop/db';
import { eq } from 'drizzle-orm';

export type InviteState = { acceptedAt: Date | null; revokedAt: Date | null; expiresAt: Date };

/**
 * Anyone when sign-up is open; otherwise admins always, and others need an invite that is not
 * accepted, revoked or expired.
 */
export function decideEligibility(input: {
  email: string;
  adminEmails: readonly string[];
  invites: readonly InviteState[];
  now: Date;
  open?: boolean;
}): boolean {
  if (input.open) return true;
  if (input.adminEmails.includes(normalizeEmail(input.email))) return true;
  return input.invites.some(
    (invite) => !invite.acceptedAt && !invite.revokedAt && invite.expiresAt > input.now,
  );
}

/** May this address create an account? Checked before sending a code and again at creation. */
export async function isEligibleToRegister(
  db: Database,
  env: Pick<ServerEnv, 'adminEmails' | 'signupMode'>,
  email: string,
  now: Date,
): Promise<boolean> {
  if (env.signupMode === 'open') return true;
  const address = normalizeEmail(email);
  const rows = await db
    .select({
      acceptedAt: invites.acceptedAt,
      revokedAt: invites.revokedAt,
      expiresAt: invites.expiresAt,
    })
    .from(invites)
    .where(eq(invites.email, address));
  return decideEligibility({ email: address, adminEmails: env.adminEmails, invites: rows, now });
}
