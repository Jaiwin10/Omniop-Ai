import { PLANS, type Plans } from '@omniop/contracts';
import {
  architectures,
  type Database,
  handoffs,
  projects,
  proofRuns,
  workspaces,
} from '@omniop/db';
import { and, count, countDistinct, eq, gte } from 'drizzle-orm';

export type QuotaKind = 'projects' | 'designsPerDay' | 'proofRunsPerDay' | 'handoffsPerDay';
export type QuotaRefusal = { limit: number; message: string };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const MESSAGES: Record<QuotaKind, (n: number, plan: string) => string> = {
  projects: (n, plan) =>
    `You've reached the ${plan} limit of ${plural(n, 'project')}. Delete one to start another.`,
  designsPerDay: (n, plan) =>
    `You've reached today's ${plan} limit of ${plural(n, 'option design')}. It resets at midnight UTC.`,
  proofRunsPerDay: (n, plan) =>
    `You've reached today's ${plan} limit of ${plural(n, 'test run')}. It resets at midnight UTC.`,
  handoffsPerDay: (n, plan) =>
    `You've reached today's ${plan} limit of ${plural(n, 'handoff')}. It resets at midnight UTC.`,
};

/** Per-workspace limits from the workspace's plan. Refusals never lose work: nothing has started. */
export function createQuotas(deps: { db: Database; plans?: Plans; now: () => Date }) {
  const plans: Plans = deps.plans ?? PLANS;

  async function used(kind: QuotaKind, workspaceId: string): Promise<number> {
    const now = deps.now();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const db = deps.db;
    switch (kind) {
      case 'projects':
        return (
          (
            await db
              .select({ n: count() })
              .from(projects)
              .where(eq(projects.workspaceId, workspaceId))
          )[0]?.n ?? 0
        );
      case 'designsPerDay':
        return (
          (
            await db
              .select({ n: countDistinct(architectures.generation) })
              .from(architectures)
              .where(
                and(
                  eq(architectures.workspaceId, workspaceId),
                  gte(architectures.createdAt, today),
                ),
              )
          )[0]?.n ?? 0
        );
      case 'proofRunsPerDay':
        return (
          (
            await db
              .select({ n: count() })
              .from(proofRuns)
              .where(and(eq(proofRuns.workspaceId, workspaceId), gte(proofRuns.createdAt, today)))
          )[0]?.n ?? 0
        );
      case 'handoffsPerDay':
        return (
          (
            await db
              .select({ n: count() })
              .from(handoffs)
              .where(and(eq(handoffs.workspaceId, workspaceId), gte(handoffs.createdAt, today)))
          )[0]?.n ?? 0
        );
    }
  }

  return {
    plans,
    /** Null when there is room for one more; otherwise the limit and a plain explanation. */
    async check(kind: QuotaKind, workspaceId: string): Promise<QuotaRefusal | null> {
      const [row] = await deps.db
        .select({ plan: workspaces.plan })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId));
      const plan = plans[row?.plan ?? 'beta'] ?? plans.beta ?? PLANS.beta;
      const limit = plan.limits[kind];
      return (await used(kind, workspaceId)) >= limit
        ? { limit, message: MESSAGES[kind](limit, plan.name) }
        : null;
    },
  };
}

export type Quotas = ReturnType<typeof createQuotas>;
