import type { ServerEnv } from '@omniop/config';
import { normalizeEmail, type Plans } from '@omniop/contracts';
import { type Database, feedbackNotes, proofRuns, watches } from '@omniop/db';
import { count, eq, isNull, max, sql } from 'drizzle-orm';
import type { App } from '../../app';
import { type ReadinessCheck, runReadiness } from '../../readiness';

const monthStart = (now: Date) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** People and system health for admins: counts and dates only, never anyone's content. */
export function registerSystemRoutes(
  app: App,
  deps: {
    db: Database;
    env: ServerEnv;
    now: () => Date;
    version?: string;
    plans: Plans;
    /** Full readiness details (latencies, versions) for admins; the public answer has none. */
    readinessChecks: Record<string, ReadinessCheck>;
  },
): void {
  const { requireViewer, requireAdmin } = app.guards;
  const admin = [requireViewer, requireAdmin];

  app.get('/v1/admin/people', { preHandler: admin }, async () => {
    const since = monthStart(deps.now());
    const rows = await deps.db.execute<{
      id: string;
      email: string;
      name: string;
      created_at: Date;
      last_active_at: Date | null;
      projects: number;
      ai_usd: string;
      suspended: boolean;
      plan: string | null;
    }>(sql`
      select u.id, u.email, u.name, u.created_at,
        -- Sessions end on sign-out or suspension, so their work and AI use count too.
        greatest(
          (select max(s.updated_at) from sessions s where s.user_id = u.id),
          (select max(p.updated_at) from projects p
             join workspace_members m on m.workspace_id = p.workspace_id where m.user_id = u.id),
          (select max(l.created_at) from ai_spend_ledger l where l.user_id = u.id)
        ) as last_active_at,
        (select count(*)::int from projects p
           join workspace_members m on m.workspace_id = p.workspace_id where m.user_id = u.id) as projects,
        (select coalesce(sum(coalesce(l.actual_usd, l.reserved_usd)), 0)::numeric(20,9)::text from ai_spend_ledger l
           where l.user_id = u.id and l.created_at >= ${since} and l.status <> 'failed') as ai_usd,
        exists (select 1 from user_suspensions x where x.user_id = u.id) as suspended,
        (select w.plan from workspaces w join workspace_members m on m.workspace_id = w.id
           where m.user_id = u.id order by w.created_at limit 1) as plan
      from users u
      order by u.created_at desc
      limit 500`);
    return {
      people: rows.rows.map((r) => ({
        id: r.id,
        email: r.email,
        name: r.name,
        joinedAt: new Date(r.created_at).toISOString(),
        lastActiveAt: r.last_active_at ? new Date(r.last_active_at).toISOString() : null,
        projects: r.projects,
        aiUsdThisMonth: r.ai_usd,
        suspended: r.suspended,
        plan: r.plan ? (deps.plans[r.plan]?.name ?? r.plan) : null,
        isAdmin: deps.env.adminEmails.includes(normalizeEmail(r.email)),
      })),
    };
  });

  app.get('/v1/admin/system', { preHandler: admin }, async () => {
    let database = 'ok';
    try {
      await deps.db.execute(sql`select 1`);
    } catch {
      database = 'unavailable';
    }
    const latestRuns = await deps.db.execute<{
      source_id: string;
      status: string;
      started_at: Date;
      finished_at: Date | null;
    }>(sql`
      select distinct on (source_id) source_id, status, started_at, finished_at
      from registry_runs order by source_id, started_at desc`);
    const [watch] = await deps.db.select({ checkedAt: max(watches.checkedAt) }).from(watches);
    const [running] = await deps.db
      .select({ n: count() })
      .from(proofRuns)
      .where(eq(proofRuns.status, 'running'));
    const [feedback] = await deps.db
      .select({ n: count() })
      .from(feedbackNotes)
      .where(isNull(feedbackNotes.handledAt));
    const spend = await deps.db.execute<{ usd: string }>(sql`
      select coalesce(sum(coalesce(actual_usd, reserved_usd)), 0)::numeric(20,9)::text as usd
      from ai_spend_ledger where created_at >= ${monthStart(deps.now())} and status <> 'failed'`);
    const readiness = await runReadiness(deps.readinessChecks, deps.env.readinessTimeoutMs);
    return {
      version: deps.version ?? 'unknown',
      uptimeSeconds: Math.round((deps.now().getTime() - app.metrics.startedAt.getTime()) / 1000),
      database,
      registry: latestRuns.rows.map((r) => ({
        source: r.source_id,
        status: r.status,
        startedAt: new Date(r.started_at).toISOString(),
        finishedAt: r.finished_at ? new Date(r.finished_at).toISOString() : null,
      })),
      watchCheckedAt: watch?.checkedAt?.toISOString() ?? null,
      proofRunsRunning: running?.n ?? 0,
      openFeedback: feedback?.n ?? 0,
      aiUsdThisMonth: spend.rows[0]?.usd ?? '0.000000000',
      requests: app.metrics.snapshot(),
      checks: readiness.checks,
      /** Whether people's own provider keys can be stored; the key itself is never shown. */
      keyVault: deps.env.keyEncryptionKey ? 'configured' : 'missing',
    };
  });
}
