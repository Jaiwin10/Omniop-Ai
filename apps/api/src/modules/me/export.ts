import type { ExportDocument } from '@omniop/contracts';
import {
  accessKeys,
  accounts,
  aiSpendLedger,
  architectures,
  consentEvents,
  conversations,
  counterSessions,
  type Database,
  drafts,
  feedbackNotes,
  handoffs,
  invites,
  messageFeedback,
  messages,
  projectBriefs,
  projectEconomics,
  projects,
  projectTwins,
  proofResults,
  proofRuns,
  proofSets,
  providerKeys,
  sessions,
  users,
  waitlistEntries,
  watchAlerts,
  watches,
  workspaceMembers,
  workspaces,
} from '@omniop/db';
import { asc, eq, inArray, sql } from 'drizzle-orm';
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
  accessKeys: { name: string; createdAt: Date; lastUsedAt: Date | null; revokedAt: Date | null }[];
  workspaces: {
    id: string;
    name: string;
    role: string;
    drafts: { key: string; text: string; updatedAt: Date }[];
    providerKeys: { providerId: string; label: string; createdAt: Date }[];
    conversations: {
      id: string;
      title: string;
      createdAt: Date;
      messages: {
        role: 'user' | 'assistant';
        content: string;
        status: string;
        model: string | null;
        createdAt: Date;
        feedback: { rating: 'up' | 'down'; comment: string | null } | null;
      }[];
    }[];
    projects: {
      id: string;
      title: string;
      description: string;
      status: string;
      createdAt: Date;
      briefs: { version: number; source: string; brief: unknown; createdAt: Date }[];
      economics: unknown;
      proofSet: unknown;
      proofRuns: unknown[];
      counterSessions: unknown[];
      watch: unknown;
      handoffs: unknown[];
      architectures: {
        generation: number;
        briefVersion: number;
        option: unknown;
        createdAt: Date;
      }[];
    }[];
  }[];
  aiUsage: {
    createdAt: Date;
    workflow: string;
    model: string;
    usd: string;
    inputTokens: number | null;
    outputTokens: number | null;
  }[];
  privacy: { usageLearning: boolean };
  consentEvents: { granted: boolean; createdAt: Date }[];
  waitlist: { createdAt: Date; note: string | null } | null;
  feedback: { message: string; page: string | null; createdAt: Date }[];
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
    accessKeys: records.accessKeys.map((key) => ({
      name: key.name,
      createdAt: iso(key.createdAt),
      lastUsedAt: key.lastUsedAt ? iso(key.lastUsedAt) : null,
      revokedAt: key.revokedAt ? iso(key.revokedAt) : null,
    })),
    workspaces: records.workspaces.map((workspace) => ({
      ...workspace,
      drafts: workspace.drafts.map((draft) => ({ ...draft, updatedAt: iso(draft.updatedAt) })),
      providerKeys: workspace.providerKeys.map((k) => ({ ...k, createdAt: iso(k.createdAt) })),
      conversations: workspace.conversations.map((conversation) => ({
        ...conversation,
        createdAt: iso(conversation.createdAt),
        messages: conversation.messages.map((message) => ({
          ...message,
          createdAt: iso(message.createdAt),
        })),
      })),
      projects: workspace.projects.map((project) => ({
        ...project,
        createdAt: iso(project.createdAt),
        briefs: project.briefs.map((b) => ({ ...b, createdAt: iso(b.createdAt) })),
        architectures: project.architectures.map((a) => ({ ...a, createdAt: iso(a.createdAt) })),
      })),
    })),
    aiUsage: records.aiUsage.map(({ createdAt, ...usage }) => ({ at: iso(createdAt), ...usage })),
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
    feedback: records.feedback.map((f) => ({
      message: f.message,
      page: f.page,
      sentAt: iso(f.createdAt),
    })),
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
  const workspaceIds = memberships.map((workspace) => workspace.id);
  const chats = workspaceIds.length
    ? await db
        .select()
        .from(conversations)
        .where(inArray(conversations.workspaceId, workspaceIds))
        .orderBy(asc(conversations.createdAt))
    : [];
  const chatMessages = chats.length
    ? await db
        .select({
          message: messages,
          rating: messageFeedback.rating,
          comment: messageFeedback.comment,
        })
        .from(messages)
        .leftJoin(messageFeedback, eq(messageFeedback.messageId, messages.id))
        .where(inArray(messages.workspaceId, workspaceIds))
        .orderBy(asc(messages.seq))
    : [];
  const projectRows = workspaceIds.length
    ? await db
        .select()
        .from(projects)
        .where(inArray(projects.workspaceId, workspaceIds))
        .orderBy(asc(projects.createdAt))
    : [];
  const briefRows = projectRows.length
    ? await db
        .select()
        .from(projectBriefs)
        .where(inArray(projectBriefs.workspaceId, workspaceIds))
        .orderBy(asc(projectBriefs.version))
    : [];
  const architectureRows = projectRows.length
    ? await db
        .select()
        .from(architectures)
        .where(inArray(architectures.workspaceId, workspaceIds))
        .orderBy(asc(architectures.generation), asc(architectures.position))
    : [];
  const economicsRows = projectRows.length
    ? await db
        .select({ projectId: projectEconomics.projectId, inputs: projectEconomics.inputs })
        .from(projectEconomics)
        .where(inArray(projectEconomics.workspaceId, workspaceIds))
    : [];
  const twinRows = projectRows.length
    ? await db
        .select({ projectId: projectTwins.projectId, inputs: projectTwins.inputs })
        .from(projectTwins)
        .where(inArray(projectTwins.workspaceId, workspaceIds))
    : [];
  const proofSetRows = projectRows.length
    ? await db
        .select({ projectId: proofSets.projectId, taskSet: proofSets.taskSet })
        .from(proofSets)
        .where(inArray(proofSets.workspaceId, workspaceIds))
    : [];
  const runRows = projectRows.length
    ? await db
        .select({
          id: proofRuns.id,
          projectId: proofRuns.projectId,
          status: proofRuns.status,
          createdAt: proofRuns.createdAt,
          models: proofRuns.models,
          cases: proofRuns.cases,
          spentUsd: proofRuns.spentUsd,
        })
        .from(proofRuns)
        .where(inArray(proofRuns.workspaceId, workspaceIds))
        .orderBy(asc(proofRuns.createdAt))
    : [];
  const counterRows = projectRows.length
    ? await db
        .select({
          projectId: counterSessions.projectId,
          status: counterSessions.status,
          notes: counterSessions.notes,
          turns: counterSessions.turns,
          spentUsd: counterSessions.spentUsd,
          createdAt: counterSessions.createdAt,
        })
        .from(counterSessions)
        .where(inArray(counterSessions.workspaceId, workspaceIds))
        .orderBy(asc(counterSessions.createdAt))
    : [];
  const resultRows = runRows.length
    ? await db
        .select({
          runId: proofResults.runId,
          caseId: proofResults.caseId,
          providerId: proofResults.providerId,
          modelKey: proofResults.modelKey,
          status: proofResults.status,
          output: proofResults.output,
          autoPass: proofResults.autoPass,
          humanPass: proofResults.humanPass,
          costUsd: proofResults.costUsd,
        })
        .from(proofResults)
        .where(inArray(proofResults.workspaceId, workspaceIds))
        .orderBy(asc(proofResults.position))
    : [];
  const watchRows = projectRows.length
    ? await db
        .select({
          id: watches.id,
          projectId: watches.projectId,
          architectureId: watches.architectureId,
          baseline: watches.baseline,
          createdAt: watches.createdAt,
        })
        .from(watches)
        .where(inArray(watches.workspaceId, workspaceIds))
    : [];
  const alertRows = watchRows.length
    ? await db
        .select({
          watchId: watchAlerts.watchId,
          change: watchAlerts.change,
          createdAt: watchAlerts.createdAt,
          resolvedAt: watchAlerts.resolvedAt,
        })
        .from(watchAlerts)
        .where(inArray(watchAlerts.workspaceId, workspaceIds))
        .orderBy(asc(watchAlerts.createdAt))
    : [];
  const handoffRows = projectRows.length
    ? await db
        .select({
          projectId: handoffs.projectId,
          version: handoffs.version,
          snapshot: handoffs.snapshot,
        })
        .from(handoffs)
        .where(inArray(handoffs.workspaceId, workspaceIds))
        .orderBy(asc(handoffs.version))
    : [];
  const keyRows = workspaceIds.length
    ? await db
        .select({
          workspaceId: providerKeys.workspaceId,
          providerId: providerKeys.providerId,
          label: providerKeys.label,
          createdAt: providerKeys.createdAt,
        })
        .from(providerKeys)
        .where(inArray(providerKeys.workspaceId, workspaceIds))
    : [];
  const usage = await db
    .select({
      createdAt: aiSpendLedger.createdAt,
      workflow: aiSpendLedger.workflow,
      model: sql<string>`${aiSpendLedger.providerId} || '/' || ${aiSpendLedger.modelKey}`,
      usd: sql<string>`coalesce(${aiSpendLedger.actualUsd}, ${aiSpendLedger.reservedUsd})::text`,
      inputTokens: aiSpendLedger.inputTokens,
      outputTokens: aiSpendLedger.outputTokens,
    })
    .from(aiSpendLedger)
    .where(eq(aiSpendLedger.userId, userId))
    .orderBy(asc(aiSpendLedger.createdAt));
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
    accessKeys: await db
      .select({
        name: accessKeys.name,
        createdAt: accessKeys.createdAt,
        lastUsedAt: accessKeys.lastUsedAt,
        revokedAt: accessKeys.revokedAt,
      })
      .from(accessKeys)
      .where(eq(accessKeys.userId, userId))
      .orderBy(asc(accessKeys.createdAt)),
    workspaces: memberships.map((workspace) => ({
      ...workspace,
      drafts: workspaceDrafts
        .filter((draft) => draft.workspaceId === workspace.id)
        .map(({ key, text, updatedAt }) => ({ key, text, updatedAt })),
      providerKeys: keyRows
        .filter((k) => k.workspaceId === workspace.id)
        .map(({ providerId, label, createdAt }) => ({ providerId, label, createdAt })),
      conversations: chats
        .filter((chat) => chat.workspaceId === workspace.id)
        .map((chat) => ({
          id: chat.id,
          title: chat.title,
          createdAt: chat.createdAt,
          messages: chatMessages
            .filter(({ message }) => message.conversationId === chat.id)
            .map(({ message, rating, comment }) => ({
              role: message.role,
              content: message.content,
              status: message.status,
              model:
                message.providerId && message.modelKey
                  ? `${message.providerId}/${message.modelKey}`
                  : null,
              createdAt: message.createdAt,
              feedback: rating ? { rating, comment } : null,
            })),
        })),
      projects: projectRows
        .filter((project) => project.workspaceId === workspace.id)
        .map((project) => ({
          id: project.id,
          title: project.title,
          description: project.description,
          status: project.status,
          createdAt: project.createdAt,
          briefs: briefRows
            .filter((b) => b.projectId === project.id)
            .map((b) => ({
              version: b.version,
              source: b.source,
              brief: b.brief,
              createdAt: b.createdAt,
            })),
          economics: economicsRows.find((e) => e.projectId === project.id)?.inputs ?? null,
          stressTest: twinRows.find((t) => t.projectId === project.id)?.inputs ?? null,
          proofSet: proofSetRows.find((s) => s.projectId === project.id)?.taskSet ?? null,
          handoffs: handoffRows
            .filter((h) => h.projectId === project.id)
            .map(({ projectId: _p, ...h }) => h),
          watch: (() => {
            const w = watchRows.find((row) => row.projectId === project.id);
            if (!w) return null;
            return {
              architectureId: w.architectureId,
              baseline: w.baseline,
              watchedAt: w.createdAt.toISOString(),
              alerts: alertRows
                .filter((a) => a.watchId === w.id)
                .map((a) => ({
                  change: a.change,
                  raisedAt: a.createdAt.toISOString(),
                  resolvedAt: a.resolvedAt?.toISOString() ?? null,
                })),
            };
          })(),
          proofRuns: runRows
            .filter((r) => r.projectId === project.id)
            .map(({ id, projectId: _project, createdAt, ...run }) => ({
              ...run,
              createdAt: createdAt.toISOString(),
              results: resultRows.filter((r) => r.runId === id).map(({ runId: _run, ...r }) => r),
            })),
          counterSessions: counterRows
            .filter((c) => c.projectId === project.id)
            .map(({ projectId: _project, createdAt, ...session }) => ({
              ...session,
              createdAt: createdAt.toISOString(),
            })),
          architectures: architectureRows
            .filter((a) => a.projectId === project.id)
            .map((a) => ({
              generation: a.generation,
              briefVersion: a.briefVersion,
              option: a.option,
              createdAt: a.createdAt,
            })),
        })),
    })),
    aiUsage: usage,
    privacy: await getPrivacy(db, userId),
    consentEvents: await db
      .select({ granted: consentEvents.granted, createdAt: consentEvents.createdAt })
      .from(consentEvents)
      .where(eq(consentEvents.userId, userId))
      .orderBy(asc(consentEvents.createdAt)),
    waitlist: waitlist ?? null,
    feedback: await db
      .select({
        message: feedbackNotes.message,
        page: feedbackNotes.page,
        createdAt: feedbackNotes.createdAt,
      })
      .from(feedbackNotes)
      .where(eq(feedbackNotes.userId, userId))
      .orderBy(asc(feedbackNotes.createdAt)),
    invites: await db
      .select({ createdAt: invites.createdAt, acceptedAt: invites.acceptedAt })
      .from(invites)
      .where(eq(invites.email, user.email)),
  };
}
