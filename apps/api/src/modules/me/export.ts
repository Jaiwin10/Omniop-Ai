import type { ExportDocument } from '@omniop/contracts';
import {
  accounts,
  consentEvents,
  type Database,
  drafts,
  invites,
  sessions,
  users,
  waitlistEntries,
  workspaceMembers,
  workspaces,
} from '@omniop/db';
import { asc, eq, inArray } from 'drizzle-orm';
import { getPrivacy } from './privacy';

/** Only the fields a person may take with them: no tokens, password hashes or codes. */
export type ExportRecords = {
  user: { id: string; email: string; name: string; createdAt: Date };
  accounts: { providerId: string; createdAt: Date }[];
  sessions: {
    createdAt: Date;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
  }[];
  workspaces: {
    id: string;
    name: string;
    role: string;
    drafts: { key: string; text: string; updatedAt: Date }[];
  }[];
  privacy: { usageLearning: boolean };
  consentEvents: { granted: boolean; createdAt: Date }[];
  waitlist: { createdAt: Date; note: string | null } | null;
  invites: { createdAt: Date; acceptedAt: Date | null }[];
};

const iso = (date: Date) => date.toISOString();

export function buildExport(records: ExportRecords, now: Date): ExportDocument {
  return {
    format: 'omniop-export/1',
    exportedAt: iso(now),
    account: { ...records.user, createdAt: iso(records.user.createdAt) },
    signInMethods: records.accounts.map((account) => ({
      provider: account.providerId,
      linkedAt: iso(account.createdAt),
    })),
    sessions: records.sessions.map((session) => ({
      createdAt: iso(session.createdAt),
      expiresAt: iso(session.expiresAt),
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
    })),
    workspaces: records.workspaces.map((workspace) => ({
      ...workspace,
      drafts: workspace.drafts.map((draft) => ({ ...draft, updatedAt: iso(draft.updatedAt) })),
    })),
    privacy: {
      usageLearning: records.privacy.usageLearning,
      history: records.consentEvents.map((event) => ({
        granted: event.granted,
        at: iso(event.createdAt),
      })),
    },
    waitlist: records.waitlist
      ? { joinedAt: iso(records.waitlist.createdAt), note: records.waitlist.note }
      : null,
    invites: records.invites.map((invite) => ({
      createdAt: iso(invite.createdAt),
      acceptedAt: invite.acceptedAt ? iso(invite.acceptedAt) : null,
    })),
  };
}

export async function loadExportRecords(db: Database, userId: string): Promise<ExportRecords> {
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) throw new Error('no such user');
  const memberships = await db
    .select({ id: workspaces.id, name: workspaces.name, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId));
  const workspaceDrafts = memberships.length
    ? await db
        .select({
          workspaceId: drafts.workspaceId,
          key: drafts.key,
          text: drafts.text,
          updatedAt: drafts.updatedAt,
        })
        .from(drafts)
        .where(
          inArray(
            drafts.workspaceId,
            memberships.map((workspace) => workspace.id),
          ),
        )
    : [];
  const [waitlist] = await db
    .select({ createdAt: waitlistEntries.createdAt, note: waitlistEntries.note })
    .from(waitlistEntries)
    .where(eq(waitlistEntries.email, user.email));
  return {
    user,
    accounts: await db
      .select({ providerId: accounts.providerId, createdAt: accounts.createdAt })
      .from(accounts)
      .where(eq(accounts.userId, userId)),
    sessions: await db
      .select({
        createdAt: sessions.createdAt,
        expiresAt: sessions.expiresAt,
        userAgent: sessions.userAgent,
        ipAddress: sessions.ipAddress,
      })
      .from(sessions)
      .where(eq(sessions.userId, userId)),
    workspaces: memberships.map((workspace) => ({
      ...workspace,
      drafts: workspaceDrafts
        .filter((draft) => draft.workspaceId === workspace.id)
        .map(({ key, text, updatedAt }) => ({ key, text, updatedAt })),
    })),
    privacy: await getPrivacy(db, userId),
    consentEvents: await db
      .select({ granted: consentEvents.granted, createdAt: consentEvents.createdAt })
      .from(consentEvents)
      .where(eq(consentEvents.userId, userId))
      .orderBy(asc(consentEvents.createdAt)),
    waitlist: waitlist ?? null,
    invites: await db
      .select({ createdAt: invites.createdAt, acceptedAt: invites.acceptedAt })
      .from(invites)
      .where(eq(invites.email, user.email)),
  };
}
