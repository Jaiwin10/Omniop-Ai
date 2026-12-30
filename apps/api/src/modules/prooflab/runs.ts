import { type ProofModel, StartRun } from '@omniop/contracts';
import { type Database, proofResults, proofRuns, providerKeys } from '@omniop/db';
import { planRun } from '@omniop/prooflab';
import { isByokProvider } from '@omniop/providers';
import { candidateModels } from '@omniop/registry';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import type { Quotas } from '../plans/quotas';
import { getProject } from '../projects/store';
import { labModels } from './models';
import type { Runner } from './runner';
import { viewRun } from './runner';
import { getTaskSet } from './sets';

const Id = z.object({ id: z.uuid() });
const RunId = z.object({ id: z.uuid(), runId: z.uuid() });

/** ProofLab runs of a project: start (with limits and confirmation), watch, cancel, review. */
export function registerRunRoutes(
  app: App,
  deps: { db: Database; runner: Runner; now: () => Date; quotas: Quotas },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const notFound = (id: string) => errorBody('not_found', 'Not found.', id);

  app.post(
    '/v1/projects/:id/prooflab/runs',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Id, body: StartRun } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(notFound(request.id));
      const quota = await deps.quotas.check('proofRunsPerDay', viewer.workspaceId);
      if (quota) return reply.code(409).send(errorBody('quota_reached', quota.message, request.id));
      const saved = await getTaskSet(deps.db, viewer.workspaceId, project.id);
      if (!saved) {
        return reply
          .code(409)
          .send(errorBody('no_task_set', 'Add your examples first.', request.id));
      }
      // A run of only some examples, such as the ones that went wrong last time.
      const only = request.body.caseIds;
      const taskSet = only
        ? { ...saved, cases: saved.cases.filter((c) => only.includes(c.id)) }
        : saved;
      if (taskSet.cases.length === 0) {
        return reply
          .code(422)
          .send(
            errorBody('no_cases', 'Those examples are no longer in your saved set.', request.id),
          );
      }
      const wanted = [
        ...new Map(request.body.models.map((m) => [`${m.providerId}/${m.modelKey}`, m])).values(),
      ];
      const keys = await deps.db
        .select({ providerId: providerKeys.providerId })
        .from(providerKeys)
        .where(eq(providerKeys.workspaceId, viewer.workspaceId));
      const missing = wanted.find(
        (m) => !isByokProvider(m.providerId) || !keys.some((k) => k.providerId === m.providerId),
      );
      if (missing) {
        return reply.code(409).send({
          ...errorBody(
            'missing_key',
            `Add your ${missing.providerId} key to run this model.`,
            request.id,
          ),
          providerId: missing.providerId,
        });
      }
      // Catalog prices at the moment the run starts, kept with the run.
      const priced = await candidateModels(deps.db, {}, deps.now());
      const models: ProofModel[] = [];
      for (const m of wanted) {
        const found = priced.find(
          (c) => c.providerId === m.providerId && c.modelKey === m.modelKey,
        );
        if (!found) {
          return reply.code(422).send({
            ...errorBody(
              'unpriced_model',
              'This model has no usable catalog price, so its cost could not be measured.',
              request.id,
            ),
            model: m,
          });
        }
        models.push({
          providerId: found.providerId,
          modelKey: found.modelKey,
          displayName: found.displayName,
          inputPerM: found.inputPerM,
          outputPerM: found.outputPerM,
          ...(found.cachedInputPerM ? { cachedInputPerM: found.cachedInputPerM } : {}),
        });
      }
      const plan = planRun({ ...taskSet, models, spendLimitUsd: request.body.spendLimitUsd });
      if (plan.problems.length > 0) {
        return reply
          .code(422)
          .send({ ...errorBody('over_limits', 'This run is over the limits.', request.id), plan });
      }
      if (plan.needsConfirmation && !request.body.confirm) {
        return reply.code(409).send({
          ...errorBody('confirmation_required', 'Confirm the cost before running.', request.id),
          plan,
        });
      }
      let runId: string;
      try {
        // Saved together: a run seen without its questions would be finished as if it had none (KI-126).
        runId = await deps.db.transaction(async (tx) => {
          const [run] = await tx
            .insert(proofRuns)
            .values({
              workspaceId: viewer.workspaceId,
              projectId: project.id,
              status: 'running',
              instructions: taskSet.instructions,
              maxOutputTokens: taskSet.maxOutputTokens,
              cases: taskSet.cases,
              models,
              spendLimitUsd: request.body.spendLimitUsd,
              worstCaseUsd: plan.worstCaseUsd,
              createdBy: viewer.userId,
              createdAt: deps.now(),
            })
            .returning({ id: proofRuns.id });
          if (!run) throw new Error('run not created');
          // Case by case, each on every model, so models face the same conditions at the same time.
          await tx.insert(proofResults).values(
            taskSet.cases.flatMap((c, i) =>
              models.map((m, j) => ({
                runId: run.id,
                workspaceId: viewer.workspaceId,
                position: i * models.length + j,
                caseId: c.id,
                providerId: m.providerId,
                modelKey: m.modelKey,
              })),
            ),
          );
          return run.id;
        });
      } catch (error) {
        if (
          (error as { cause?: { code?: string }; code?: string })?.cause?.code === '23505' ||
          (error as { code?: string })?.code === '23505'
        ) {
          return reply
            .code(409)
            .send(
              errorBody(
                'run_in_progress',
                'Another run is still going. Wait for it or cancel it.',
                request.id,
              ),
            );
        }
        throw error;
      }
      deps.runner.start(runId, viewer.workspaceId);
      return reply.code(202).send(await viewRun(deps.db, viewer.workspaceId, project.id, runId));
    },
  );

  // Every model Omniop can run with a person's own key and price from the catalog.
  app.get('/v1/prooflab/models', { preHandler: requireViewer }, async () => {
    // The same pool runs are priced from, so every listed model can start a run.
    const priced = await candidateModels(deps.db, {}, deps.now());
    return {
      models: labModels(priced)
        .filter((c) => isByokProvider(c.providerId))
        .sort(
          (a, b) =>
            a.providerId.localeCompare(b.providerId) || a.displayName.localeCompare(b.displayName),
        )
        .map(({ providerId, modelKey, displayName }) => ({ providerId, modelKey, displayName })),
    };
  });

  app.get(
    '/v1/projects/:id/prooflab/runs',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return reply.code(404).send(notFound(request.id));
      const runs = await deps.db
        .select({
          id: proofRuns.id,
          status: proofRuns.status,
          spentUsd: proofRuns.spentUsd,
          createdAt: proofRuns.createdAt,
        })
        .from(proofRuns)
        .where(and(eq(proofRuns.workspaceId, workspaceId), eq(proofRuns.projectId, project.id)))
        .orderBy(desc(proofRuns.createdAt))
        .limit(20);
      return { runs: runs.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
    },
  );

  app.get(
    '/v1/projects/:id/prooflab/runs/:runId',
    { preHandler: requireViewer, schema: { params: RunId } },
    async (request, reply) => {
      const run = await viewRun(
        deps.db,
        viewerOf(request).workspaceId,
        request.params.id,
        request.params.runId,
      );
      // Its process may be gone: someone waiting for a run is reason enough to look (KI-131).
      if (run?.finishedAt === null) deps.runner.wake();
      return run ?? reply.code(404).send(notFound(request.id));
    },
  );

  app.post(
    '/v1/projects/:id/prooflab/runs/:runId/cancel',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: RunId } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const updated = await deps.db
        .update(proofRuns)
        .set({ status: 'cancelled', stopReason: 'Cancelled.' })
        .where(
          and(
            eq(proofRuns.id, request.params.runId),
            eq(proofRuns.workspaceId, workspaceId),
            eq(proofRuns.projectId, request.params.id),
            eq(proofRuns.status, 'running'),
          ),
        )
        .returning({ id: proofRuns.id });
      if (updated.length > 0) {
        deps.runner.cancel(request.params.runId);
        deps.runner.wake(); // Nobody may be executing it; the poller then closes it.
      }
      const run = await viewRun(deps.db, workspaceId, request.params.id, request.params.runId);
      return run ?? reply.code(404).send(notFound(request.id));
    },
  );

  app.patch(
    '/v1/projects/:id/prooflab/runs/:runId/results/:resultId',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: {
        params: RunId.extend({ resultId: z.uuid() }),
        body: z.object({ humanPass: z.boolean().nullable() }),
      },
    },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const run = await viewRun(deps.db, workspaceId, request.params.id, request.params.runId);
      if (!run) return reply.code(404).send(notFound(request.id));
      await deps.db
        .update(proofResults)
        .set({ humanPass: request.body.humanPass })
        .where(
          and(
            eq(proofResults.id, request.params.resultId),
            eq(proofResults.runId, run.id),
            eq(proofResults.workspaceId, workspaceId),
          ),
        );
      return viewRun(deps.db, workspaceId, request.params.id, request.params.runId);
    },
  );
}
