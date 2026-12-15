import { aiSpendLedger, appSettings, type Database } from '@omniop/db';
import type { Usage } from '@omniop/providers';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { costNano, fromNano, toNano, worstCaseNano } from './money';
import { type Price, priceFor } from './pricing';

/** `evaluation`: Omniop's own live checks and evaluation sets, run by a developer (KI-45). */
export type Workflow = 'chat' | 'extraction' | 'evaluation' | 'drafting';
export type RefusalReason = 'paused' | 'monthly_cap' | 'user_daily' | 'workflow_daily' | 'unpriced';

export type Reservation =
  | { ok: true; id: string; price: Price; worstCaseUsd: string }
  | { ok: false; reason: RefusalReason };

export type SpendSummary = {
  month: string;
  capUsd: string;
  spentUsd: string;
  reservedUsd: string;
  paused: boolean;
  byDay: { day: string; usd: string }[];
  byModel: { model: string; usd: string; calls: number }[];
};

export interface SpendGuard {
  reserve(input: {
    /** Null for Omniop's own evaluation runs: they count toward the month, not anyone's day. */
    userId: string | null;
    workspaceId: string | null;
    workflow: Workflow;
    provider: string;
    model: string;
    inputBound: number;
    maxOutputTokens: number;
  }): Promise<Reservation>;
  /** Records the call's real cost (even if above the reservation). */
  settle(
    id: string,
    usage: Usage,
    options?: { estimated?: boolean },
  ): Promise<{ actualUsd: string }>;
  /** A call that failed: its cost from usage when known, otherwise zero. */
  fail(id: string, usage: Usage | null): Promise<void>;
  setPaused(paused: boolean, userId: string): Promise<void>;
  isPaused(): Promise<boolean>;
  summary(): Promise<SpendSummary>;
}

const PAUSED = 'ai.paused';
const LOCK = sql`select pg_advisory_xact_lock(hashtext('omniop.ai_spend'))`;
/** Reserved rows count at their reservation, settled and failed rows at their actual cost. */
const committed = sql<string>`coalesce(sum(coalesce(${aiSpendLedger.actualUsd}, ${aiSpendLedger.reservedUsd})), 0)::text`;

const monthStart = (at: Date) => new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), 1));
const nextMonth = (at: Date) => new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
const dayStart = (at: Date) =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
const nextDay = (at: Date) =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1));

/**
 * The only door to paid AI calls. Every call reserves its worst case under one PostgreSQL advisory
 * lock, so concurrent calls can never take the month past the hard cap; refusals are explicit and
 * nothing is rerouted to another model.
 */
export function createSpendGuard(deps: {
  db: Database;
  limits: { monthlyUsd: string; userDailyUsd: string; dailyCalls: Record<string, number> };
  now: () => Date;
}): SpendGuard {
  const { db, limits, now } = deps;
  const cap = toNano(limits.monthlyUsd);
  const userDaily = toNano(limits.userDailyUsd);

  async function isPaused() {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, PAUSED));
    return row?.value === true;
  }

  return {
    isPaused,

    async reserve(input) {
      if (await isPaused()) return { ok: false, reason: 'paused' };
      const at = now();
      const price = await priceFor(db, input.provider, input.model, at);
      if (!price) return { ok: false, reason: 'unpriced' };
      const worst = worstCaseNano(price, input.inputBound, input.maxOutputTokens);
      return db.transaction(async (tx) => {
        await tx.execute(LOCK);
        const inMonth = and(
          gte(aiSpendLedger.createdAt, monthStart(at)),
          lt(aiSpendLedger.createdAt, nextMonth(at)),
        );
        const today = and(
          input.userId === null ? sql`false` : eq(aiSpendLedger.userId, input.userId),
          gte(aiSpendLedger.createdAt, dayStart(at)),
          lt(aiSpendLedger.createdAt, nextDay(at)),
        );
        const [month] = await tx.select({ usd: committed }).from(aiSpendLedger).where(inMonth);
        if (toNano(month?.usd ?? '0') + worst > cap) return { ok: false, reason: 'monthly_cap' };
        if (input.userId !== null) {
          const [day] = await tx.select({ usd: committed }).from(aiSpendLedger).where(today);
          if (toNano(day?.usd ?? '0') + worst > userDaily) {
            return { ok: false, reason: 'user_daily' };
          }
        }
        const [calls] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(aiSpendLedger)
          .where(
            and(
              input.userId === null ? sql`true` : today,
              gte(aiSpendLedger.createdAt, dayStart(at)),
              lt(aiSpendLedger.createdAt, nextDay(at)),
              eq(aiSpendLedger.workflow, input.workflow),
            ),
          );
        if ((calls?.n ?? 0) >= (limits.dailyCalls[input.workflow] ?? 0)) {
          return { ok: false, reason: 'workflow_daily' };
        }
        const [row] = await tx
          .insert(aiSpendLedger)
          .values({
            userId: input.userId,
            workspaceId: input.workspaceId,
            workflow: input.workflow,
            providerId: input.provider,
            modelKey: input.model,
            reservedUsd: fromNano(worst),
            price,
            createdAt: at,
          })
          .returning({ id: aiSpendLedger.id });
        return { ok: true, id: row?.id ?? '', price, worstCaseUsd: fromNano(worst) } as const;
      });
    },

    async settle(id, usage, options = {}) {
      const actual = await priceOf(id).then((price) => costNano(price, usage));
      await finish(id, 'settled', actual, usage, options.estimated ?? false);
      return { actualUsd: fromNano(actual) };
    },

    async fail(id, usage) {
      const actual = usage ? costNano(await priceOf(id), usage) : 0n;
      await finish(id, 'failed', actual, usage, false);
    },

    async setPaused(paused, userId) {
      await db
        .insert(appSettings)
        .values({ key: PAUSED, value: paused, updatedBy: userId, updatedAt: now() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value: paused, updatedBy: userId, updatedAt: now() },
        });
    },

    async summary() {
      const at = now();
      const inMonth = and(
        gte(aiSpendLedger.createdAt, monthStart(at)),
        lt(aiSpendLedger.createdAt, nextMonth(at)),
      );
      const [totals] = await db
        .select({
          spent: sql<string>`coalesce(sum(${aiSpendLedger.actualUsd}) filter (where ${aiSpendLedger.status} <> 'reserved'), 0)::text`,
          reserved: sql<string>`coalesce(sum(${aiSpendLedger.reservedUsd}) filter (where ${aiSpendLedger.status} = 'reserved'), 0)::text`,
        })
        .from(aiSpendLedger)
        .where(inMonth);
      const day = sql<string>`to_char(${aiSpendLedger.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`;
      const byDay = await db
        .select({ day, usd: committed })
        .from(aiSpendLedger)
        .where(inMonth)
        .groupBy(day)
        .orderBy(day);
      const model = sql<string>`${aiSpendLedger.providerId} || '/' || ${aiSpendLedger.modelKey}`;
      const byModel = await db
        .select({ model, usd: committed, calls: sql<number>`count(*)::int` })
        .from(aiSpendLedger)
        .where(inMonth)
        .groupBy(model)
        .orderBy(model);
      const usd = (value: string | undefined) => fromNano(toNano(value ?? '0'));
      return {
        month: monthStart(at).toISOString().slice(0, 7),
        capUsd: fromNano(cap),
        spentUsd: usd(totals?.spent),
        reservedUsd: usd(totals?.reserved),
        paused: await isPaused(),
        byDay: byDay.map((d) => ({ day: d.day, usd: usd(d.usd) })),
        byModel: byModel.map((m) => ({ model: m.model, usd: usd(m.usd), calls: m.calls })),
      };
    },
  };

  async function priceOf(id: string): Promise<Price> {
    const [row] = await db
      .select({ price: aiSpendLedger.price })
      .from(aiSpendLedger)
      .where(eq(aiSpendLedger.id, id));
    if (!row) throw new Error('unknown spend reservation');
    return row.price as Price;
  }

  async function finish(
    id: string,
    status: 'settled' | 'failed',
    actual: bigint,
    usage: Usage | null,
    estimated: boolean,
  ) {
    await db
      .update(aiSpendLedger)
      .set({
        status,
        actualUsd: fromNano(actual),
        inputTokens: usage?.inputTokens ?? null,
        outputTokens: usage?.outputTokens ?? null,
        cachedInputTokens: usage?.cachedInputTokens ?? null,
        estimated,
        settledAt: now(),
      })
      .where(and(eq(aiSpendLedger.id, id), eq(aiSpendLedger.status, 'reserved')));
  }
}
