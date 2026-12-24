import { type PreferredModel, UseModelBody } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { designOptions } from '../blueprint/design';
import type { Quotas } from '../plans/quotas';
import { getProject, type ProjectRecord, setPreferredModel } from '../projects/store';
import { viewRun } from './runner';

const Id = z.object({ id: z.uuid() });

/**
 * "Use this model in my plan": a model from a finished ProofLab run becomes the project's choice,
 * and the options are designed again so the plan gains an option that uses it. The choice keeps
 * its evidence (which run, how many examples it got right, and when). Choosing again replaces
 * it; removing it designs the options without it. If the options cannot be designed (such as the
 * daily design limit), the earlier choice is put back, so the plan and the choice never disagree.
 */
export function registerChoiceRoutes(
  app: App,
  deps: { db: Database; now: () => Date; quotas: Quotas },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  async function apply(
    request: FastifyRequest,
    reply: FastifyReply,
    viewer: { workspaceId: string; userId: string },
    project: ProjectRecord,
    next: PreferredModel | null,
  ) {
    await setPreferredModel(deps.db, viewer.workspaceId, project.id, next);
    const result = await designOptions(
      { ...deps, log: request.log, mustUsePreferred: next !== null },
      viewer,
      {
        ...project,
        preferredModel: next,
      },
    );
    if (!result.ok) {
      await setPreferredModel(deps.db, viewer.workspaceId, project.id, project.preferredModel);
      return reply.code(409).send(errorBody(result.code, result.message, request.id));
    }
    return reply.send({ preferredModel: next, view: result.view });
  }

  app.put(
    '/v1/projects/:id/prooflab/choice',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Id, body: UseModelBody },
      config: { rateLimit: { max: 10, timeWindow: 60_000 } },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      const { runId, providerId, modelKey } = request.body;
      const run = await viewRun(deps.db, viewer.workspaceId, project.id, runId);
      if (!run) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      const model = run.models.find((m) => m.providerId === providerId && m.modelKey === modelKey);
      const summary = run.summary.find(
        (s) => s.providerId === providerId && s.modelKey === modelKey,
      );
      if (!run.finishedAt || !model || !summary) {
        return reply
          .code(409)
          .send(
            errorBody(
              'not_tested',
              'Choose a model from a finished test that included it.',
              request.id,
            ),
          );
      }
      if (summary.needsReview > 0) {
        return reply
          .code(409)
          .send(
            errorBody(
              'needs_review',
              'Mark the answers waiting for your review first.',
              request.id,
            ),
          );
      }
      if (summary.passed === 0) {
        return reply
          .code(409)
          .send(
            errorBody(
              'none_passed',
              'This model answered none of your examples correctly.',
              request.id,
            ),
          );
      }
      const next: PreferredModel = {
        providerId,
        modelKey,
        displayName: model.displayName,
        runId: run.id,
        passed: summary.passed,
        total: run.cases.length,
        testedAt: run.finishedAt,
        chosenAt: deps.now().toISOString(),
      };
      return apply(request, reply, viewer, project, next);
    },
  );

  app.get(
    '/v1/projects/:id/prooflab/choice',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      return { preferredModel: project.preferredModel };
    },
  );

  app.delete(
    '/v1/projects/:id/prooflab/choice',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Id },
      config: { rateLimit: { max: 10, timeWindow: 60_000 } },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      if (!project.preferredModel) return reply.send({ preferredModel: null, view: null });
      return apply(request, reply, viewer, project, null);
    },
  );
}
