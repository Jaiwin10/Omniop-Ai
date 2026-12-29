import { randomUUID } from 'node:crypto';
import { type ProofCase, type ProofModel, type ProofResult, ProofRun } from '@omniop/contracts';
import { type Database, proofResults, proofRuns } from '@omniop/db';
import type { Logger } from '@omniop/observability';
import { evaluate, LIMITS, summarize } from '@omniop/prooflab';
import { isByokProvider, type ModelProvider, ProviderError } from '@omniop/providers';
import { costNano, fromNano, inputBound, toNano, worstCaseNano } from '@omniop/spend/money';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Vault } from '../vault/vault';
import { type ByokFactory, openKey, touchKey } from './keys';

const RETRYABLE = new Set(['rate_limited', 'unavailable', 'timeout']);
const CALL_TIMEOUT_MS = 60_000;
/**
 * How long a run stays with the process executing it without a renewal. Renewed before every call,
 * so it outlasts one call with its retry; after a crash another instance resumes within this time.
 */
export const LEASE_MS = 3 * CALL_TIMEOUT_MS;
/**
 * How often the poller looks while no run is unfinished. A free database rests after five minutes
 * without a question and has a limited number of hours a month; asking it every few seconds around
 * the clock would use them up in about 17 days (KI-131).
 */
export const QUIET_MS = 6 * 60 * 60_000;

/**
 * Closes runs cancelled while their executor was gone: the cancel was recorded, but nobody was
 * left to finish the run and skip its remaining cases. One transaction (KI-106): a run is never
 * seen finished while one of its results is still pending, and a crash cannot leave it so.
 */
export async function closeOrphanedCancels(db: Database, at: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(proofRuns)
      .set({ finishedAt: at, leaseOwner: null, leaseExpiresAt: null })
      .where(
        and(
          eq(proofRuns.status, 'cancelled'),
          isNull(proofRuns.finishedAt),
          sql`(${proofRuns.leaseExpiresAt} is null or ${proofRuns.leaseExpiresAt} < now())`,
        ),
      )
      .returning({ id: proofRuns.id });
    if (rows.length > 0) {
      await tx
        .update(proofResults)
        .set({ status: 'skipped' })
        .where(
          and(
            inArray(
              proofResults.runId,
              rows.map((r) => r.id),
            ),
            eq(proofResults.status, 'pending'),
          ),
        );
    }
    return rows.length;
  });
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
 * Executes runs inside an API process, one call at a time (ADR-040). A run is held under a lease
 * renewed before each call (KI-55): if the process stops, the lease lapses and any instance's
 * poller resumes the run at its first unfinished case. Every cap is checked before each call, and
 * the next call's worst case is recorded as spent before it is made, so a crash mid-call can only
 * overstate spend, never let a run pass its limit. Replies and keys are never logged.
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
  const owner = randomUUID();
  /** Runs this process is executing now. */
  const active = new Set<string>();
  let stopping = false;
  let polling: { everyMs: number; maxActive: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** True while the next look is far away because nothing was unfinished. */
  let quiet = false;
  /** Set when a run may need the poller, so a look already under way does not go quiet after it. */
  let wanted = false;

  /** Takes a run whose lease is free or lapsed (one run, or the oldest waiting one). */
  async function claim(runId?: string): Promise<{ id: string; workspaceId: string } | null> {
    const { rows } = await db.execute<{ id: string; workspace_id: string }>(sql`
      update proof_runs set lease_owner = ${owner},
        lease_expires_at = now() + make_interval(secs => ${LEASE_MS / 1000})
      where id = (
        select id from proof_runs
        where status = 'running'
          and (lease_expires_at is null or lease_expires_at < now())
          ${runId ? sql`and id = ${runId}` : sql``}
        order by created_at
        limit 1
        for update skip locked)
      returning id, workspace_id`);
    const row = rows[0];
    return row ? { id: row.id, workspaceId: row.workspace_id } : null;
  }

  /** Extends this process's lease; the run's status, or null if another process has it now. */
  async function renew(runId: string): Promise<string | null> {
    const { rows } = await db.execute<{ status: string }>(sql`
      update proof_runs
      set lease_expires_at = now() + make_interval(secs => ${LEASE_MS / 1000})
      where id = ${runId} and lease_owner = ${owner}
      returning status`);
    return rows[0]?.status ?? null;
  }

  /** Lets another process resume the run straight away (used when this one shuts down). */
  async function release(runId: string) {
    await db
      .update(proofRuns)
      .set({ leaseOwner: null, leaseExpiresAt: null })
      .where(and(eq(proofRuns.id, runId), eq(proofRuns.leaseOwner, owner)));
  }

  /** Closes the run and skips its unfinished results together (KI-106). */
  async function finish(runId: string, status: string, stopReason: string | null) {
    await db.transaction(async (tx) => {
      await tx
        .update(proofRuns)
        .set({ status, stopReason, finishedAt: deps.now(), leaseOwner: null, leaseExpiresAt: null })
        .where(eq(proofRuns.id, runId));
      await tx
        .update(proofResults)
        .set({ status: 'skipped' })
        .where(and(eq(proofResults.runId, runId), eq(proofResults.status, 'pending')));
    });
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
    if (!run) return;
    if (!deps.vault) {
      return finish(runId, 'stopped', "This server can't open saved keys right now.");
    }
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
      if (stopping) return release(runId);
      const status = await renew(runId);
      // Another process holds the run now (this one was too slow to renew): leave it to them.
      if (status === null) return;
      if (status !== 'running') return finish(runId, status, null);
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

      // Recorded before the call: if this process dies mid-call, the resumed run counts it.
      await db
        .update(proofRuns)
        .set({ spentUsd: fromNano(spent + worst) })
        .where(eq(proofRuns.id, runId));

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

      if (stopping && !outcome.ok && outcome.kind === 'aborted') {
        // Shutting down: this case stays pending for whichever process resumes the run.
        await db
          .update(proofRuns)
          .set({ spentUsd: fromNano(spent) })
          .where(eq(proofRuns.id, runId));
        return release(runId);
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
    const status = await renew(runId);
    if (status === null) return;
    await finish(runId, status === 'running' ? 'done' : status, null);
  }

  function launch(run: { id: string; workspaceId: string }) {
    active.add(run.id);
    execute(run.id, run.workspaceId)
      .catch(async (error: unknown) => {
        deps.logger?.error({ runId: run.id, kind: (error as Error)?.name }, 'prooflab run failed');
        await finish(run.id, 'stopped', 'Stopped by an unexpected error.').catch(() => undefined);
      })
      .finally(() => active.delete(run.id));
  }

  /** Resumes runs nobody is executing, and closes cancels nobody finished. */
  async function poll(maxActive: number) {
    if (stopping) return;
    await closeOrphanedCancels(db, deps.now());
    while (!stopping && active.size < maxActive) {
      const run = await claim();
      if (!run) return;
      // Shut down while claiming: shutdown() did not wait for this run, so hand it back (KI-107).
      if (stopping) return release(run.id);
      deps.logger?.info({ runId: run.id }, 'prooflab run resumed');
      launch(run);
    }
  }

  /** Whether any run, here or left by another process, still has to be finished. */
  async function unfinished(): Promise<boolean> {
    const rows = await db
      .select({ id: proofRuns.id })
      .from(proofRuns)
      .where(isNull(proofRuns.finishedAt))
      .limit(1);
    return rows.length > 0;
  }

  function lookIn(ms: number) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void look(), ms);
    timer.unref();
  }

  /** One look, then the next: soon while a run is unfinished or the look failed, else much later. */
  async function look() {
    if (!polling || stopping) return;
    wanted = false;
    let waiting = true;
    try {
      await poll(polling.maxActive);
      waiting = await unfinished();
    } catch (error) {
      deps.logger?.error({ kind: (error as Error)?.name }, 'prooflab poll failed');
    }
    if (!polling || stopping) return;
    quiet = !waiting && !wanted;
    lookIn(quiet ? QUIET_MS : polling.everyMs);
  }

  /** A run may need the poller: look soon instead of hours from now. */
  function wake() {
    wanted = true;
    if (!polling || stopping || !quiet) return;
    quiet = false;
    lookIn(polling.everyMs);
  }

  return {
    wake,
    /** Starts a new run in this process (its lease is free, so the claim succeeds). */
    start(runId: string, _workspaceId: string) {
      if (stopping) return; // A poller elsewhere picks it up.
      // Counted as active while being claimed, so a shutdown in between waits for it.
      active.add(runId);
      wake(); // Should this process fail to run it, the poller sees to it.
      void claim(runId).then(
        (run) => {
          if (run && !stopping) launch(run);
          else {
            active.delete(runId);
            if (run) void release(run.id);
          }
        },
        (error: unknown) => {
          active.delete(runId);
          deps.logger?.error({ runId, kind: (error as Error)?.name }, 'prooflab claim failed');
        },
      );
    },
    /**
     * Looks for runs whose process went away and resumes them here, at most `maxActive` at a time
     * in this process: now, then every `everyMs` while any run is unfinished. With none left it
     * goes quiet until `wake`, or for `QUIET_MS`.
     */
    startPolling(everyMs: number, maxActive = 2) {
      if (polling) return;
      polling = { everyMs, maxActive };
      void look();
    },
    /**
     * Stops polling, interrupts calls in progress and hands this process's runs back, so another
     * instance (or this one after a restart) resumes them without waiting for the lease to lapse.
     */
    async shutdown() {
      stopping = true;
      if (timer) clearTimeout(timer);
      timer = null;
      for (const controller of inFlight.values()) controller.abort();
      for (let i = 0; i < 50 && active.size > 0; i++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    },
    /** Stops the call in progress; the loop sees the cancelled status before the next call. */
    cancel(runId: string) {
      inFlight.get(runId)?.abort();
    },
  };
}

export type Runner = ReturnType<typeof createRunner>;
