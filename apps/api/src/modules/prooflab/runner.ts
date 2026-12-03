import { type ProofCase, type ProofModel, type ProofResult, ProofRun } from '@omniop/contracts';
import { type Database, proofResults, proofRuns } from '@omniop/db';
import type { Logger } from '@omniop/observability';
import { evaluate, LIMITS, summarize } from '@omniop/prooflab';
import { isByokProvider, type ModelProvider, ProviderError } from '@omniop/providers';
import { costNano, fromNano, inputBound, toNano, worstCaseNano } from '@omniop/spend/money';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Vault } from '../vault/vault';
import { type ByokFactory, openKey, touchKey } from './keys';

const RETRYABLE = new Set(['rate_limited', 'unavailable', 'timeout']);
const CALL_TIMEOUT_MS = 60_000;

/** Runs left `running` by a stopped process are marked interrupted at start-up. */
export async function markInterruptedRuns(db: Database, at: Date): Promise<number> {
  const rows = await db
    .update(proofRuns)
    .set({
      status: 'interrupted',
      stopReason: 'The server restarted during this run.',
      finishedAt: at,
    })
    .where(eq(proofRuns.status, 'running'))
    .returning({ id: proofRuns.id });
  // A cancel asked for just before the restart: the runner never got to close the run.
  await db
    .update(proofRuns)
    .set({ finishedAt: at })
    .where(and(eq(proofRuns.status, 'cancelled'), isNull(proofRuns.finishedAt)));
  await db.execute(sql`
    update proof_results set status = 'skipped'
    where status = 'pending'
      and run_id in (select id from proof_runs where status in ('interrupted', 'cancelled'))`);
  return rows.length;
}

/** A run as the project page shows it, with each model's summary. */
export async function viewRun(db: Database, workspaceId: string, projectId: string, runId: string) {
  const [run] = await db
    .select()
    .from(proofRuns)
    .where(
      and(
        eq(proofRuns.id, runId),
        eq(proofRuns.workspaceId, workspaceId),
        eq(proofRuns.projectId, projectId),
      ),
    );
  if (!run) return null;
  const rows = await db
    .select()
    .from(proofResults)
    .where(and(eq(proofResults.runId, run.id), eq(proofResults.workspaceId, workspaceId)))
    .orderBy(asc(proofResults.position));
  const results: ProofResult[] = rows.map((r) => ({
    id: r.id,
    caseId: r.caseId,
    providerId: r.providerId,
    modelKey: r.modelKey,
    status: r.status as ProofResult['status'],
    output: r.output,
    autoPass: r.autoPass,
    reason: r.reason,
    humanPass: r.humanPass,
    latencyMs: r.latencyMs,
    inputTokens: r.inputTokens,
    outputTokens: r.outputTokens,
    costUsd: r.costUsd,
    attempts: r.attempts,
    errorKind: r.errorKind,
  }));
  const models = run.models as ProofModel[];
  return ProofRun.parse({
    id: run.id,
    projectId: run.projectId,
    status: run.status,
    stopReason: run.stopReason,
    spendLimitUsd: run.spendLimitUsd,
    worstCaseUsd: run.worstCaseUsd,
    spentUsd: run.spentUsd,
    models,
    cases: run.cases,
    createdAt: run.createdAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    results,
    summary: summarize(models, results),
  });
}

type Outcome =
  | {
      ok: true;
      text: string;
      finish: string;
      usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number } | null;
      latencyMs: number;
    }
  | {
      ok: false;
      kind: string;
      usage: { inputTokens: number; outputTokens: number; cachedInputTokens: number } | null;
    };

/**
 * Executes runs inside the API process, one call at a time (ADR-040). Every cap is checked before
 * each call; replies and keys are never logged.
 */
export function createRunner(deps: {
  db: Database;
  vault: Vault | null;
  byok: ByokFactory;
  now: () => Date;
  logger?: Logger;
  retryDelayMs?: number;
}) {
  const inFlight = new Map<string, AbortController>();
  const { db } = deps;

  async function finish(runId: string, status: string, stopReason: string | null) {
    await db
      .update(proofRuns)
      .set({ status, stopReason, finishedAt: deps.now() })
      .where(eq(proofRuns.id, runId));
    await db
      .update(proofResults)
      .set({ status: 'skipped' })
      .where(and(eq(proofResults.runId, runId), eq(proofResults.status, 'pending')));
  }

  async function call(
    provider: ModelProvider,
    request: Parameters<ModelProvider['generate']>[0],
    runId: string,
  ): Promise<Outcome> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CALL_TIMEOUT_MS);
    inFlight.set(runId, controller);
    const started = performance.now();
    try {
      const reply = await provider.generate({ ...request, signal: controller.signal });
      return {
        ok: true,
        text: reply.text,
        finish: reply.finish,
        usage: reply.usage,
        latencyMs: Math.round(performance.now() - started),
      };
    } catch (error) {
      const failure = error instanceof ProviderError ? error : new ProviderError('unknown');
      return { ok: false, kind: timedOut ? 'timeout' : failure.kind, usage: failure.usage };
    } finally {
      clearTimeout(timer);
      inFlight.delete(runId);
    }
  }

  async function execute(runId: string, workspaceId: string) {
    const [run] = await db.select().from(proofRuns).where(eq(proofRuns.id, runId));
    if (!run || !deps.vault) return;
    const models = run.models as ProofModel[];
    const cases = run.cases as ProofCase[];
    const providers = new Map<string, ModelProvider | null>();
    for (const providerId of new Set(models.map((m) => m.providerId))) {
      const key = isByokProvider(providerId)
        ? await openKey(db, deps.vault, workspaceId, providerId)
        : null;
      providers.set(
        providerId,
        key && isByokProvider(providerId) ? deps.byok(providerId, key) : null,
      );
    }
    const pending = await db
      .select()
      .from(proofResults)
      .where(and(eq(proofResults.runId, runId), eq(proofResults.status, 'pending')))
      .orderBy(asc(proofResults.position));
    const deadline = run.createdAt.getTime() + LIMITS.minutes * 60_000;
    const limit = toNano(run.spendLimitUsd);
    let spent = toNano(run.spentUsd);
    let calls = 0;

    for (const row of pending) {
      const [current] = await db
        .select({ status: proofRuns.status })
        .from(proofRuns)
        .where(eq(proofRuns.id, runId));
      if (current?.status !== 'running') return finish(runId, current?.status ?? 'cancelled', null);
      if (deps.now().getTime() > deadline) {
        return finish(runId, 'stopped', `Stopped at the ${LIMITS.minutes}-minute time limit.`);
      }
      const model = models.find(
        (m) => m.providerId === row.providerId && m.modelKey === row.modelKey,
      );
      const testCase = cases.find((c) => c.id === row.caseId);
      if (!model || !testCase) continue;
      const tokens = inputBound(run.instructions || undefined, [
        { role: 'user', text: testCase.input },
      ]);
      const worst = worstCaseNano(model, tokens, run.maxOutputTokens);
      if (spent + worst > limit) {
        return finish(
          runId,
          'stopped',
          'Stopped before the next call could pass your spend limit.',
        );
      }
      const provider = providers.get(row.providerId);
      if (!provider) {
        await db
          .update(proofResults)
          .set({ status: 'failed', errorKind: 'missing_key', reason: 'No key for this provider.' })
          .where(eq(proofResults.id, row.id));
        continue;
      }

      let attempts = 0;
      let outcome: Outcome;
      for (;;) {
        if (calls >= LIMITS.calls)
          return finish(runId, 'stopped', `Stopped at the ${LIMITS.calls}-call limit.`);
        attempts += 1;
        calls += 1;
        outcome = await call(
          provider,
          {
            model: row.modelKey,
            ...(run.instructions ? { system: run.instructions } : {}),
            turns: [{ role: 'user', text: testCase.input }],
            maxOutputTokens: run.maxOutputTokens,
          },
          runId,
        );
        if (!outcome.ok && RETRYABLE.has(outcome.kind) && attempts < 2) {
          await new Promise((resolve) => setTimeout(resolve, deps.retryDelayMs ?? 1000));
          continue;
        }
        break;
      }

      // Measured cost from reported usage; a reply without usage counts at the most it could cost.
      const usage = outcome.usage;
      const cost = usage ? costNano(model, usage) : outcome.ok ? worst : 0n;
      spent += cost;
      const shared = {
        attempts,
        inputTokens: usage?.inputTokens ?? 0,
        outputTokens: usage?.outputTokens ?? 0,
        costUsd: fromNano(cost),
      };
      if (outcome.ok) {
        const verdict =
          outcome.finish === 'refused'
            ? { pass: false, reason: 'The model declined to answer' }
            : evaluate(testCase.expected, outcome.text);
        await db
          .update(proofResults)
          .set({
            ...shared,
            status: 'done',
            output: outcome.text,
            autoPass: verdict.pass,
            reason:
              outcome.finish === 'length'
                ? `${verdict.reason} (cut off at the length limit)`
                : verdict.reason,
            latencyMs: outcome.latencyMs,
            errorKind: null,
          })
          .where(eq(proofResults.id, row.id));
      } else {
        const aborted = outcome.kind === 'aborted';
        await db
          .update(proofResults)
          .set({
            ...shared,
            status: aborted ? 'skipped' : 'failed',
            errorKind: outcome.kind,
            reason: aborted ? 'Cancelled' : 'The provider returned an error',
          })
          .where(eq(proofResults.id, row.id));
      }
      await db
        .update(proofRuns)
        .set({ spentUsd: fromNano(spent) })
        .where(eq(proofRuns.id, runId));
    }
    for (const providerId of providers.keys())
      await touchKey(db, workspaceId, providerId, deps.now());
    const [current] = await db
      .select({ status: proofRuns.status })
      .from(proofRuns)
      .where(eq(proofRuns.id, runId));
    await finish(runId, current?.status === 'running' ? 'done' : (current?.status ?? 'done'), null);
  }

  return {
    start(runId: string, workspaceId: string) {
      execute(runId, workspaceId).catch(async (error: unknown) => {
        deps.logger?.error({ runId, kind: (error as Error)?.name }, 'prooflab run failed');
        await finish(runId, 'stopped', 'Stopped by an unexpected error.').catch(() => undefined);
      });
    },
    /** Stops the call in progress; the loop sees the cancelled status before the next call. */
    cancel(runId: string) {
      inFlight.get(runId)?.abort();
    },
  };
}

export type Runner = ReturnType<typeof createRunner>;
