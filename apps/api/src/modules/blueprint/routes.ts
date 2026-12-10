import { buildBlueprint, checkGrounding } from '@omniop/blueprint';
import type { BlueprintView } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { decompose } from '@omniop/intelligence';
import { candidateModels, meets } from '@omniop/registry';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import type { Quotas } from '../plans/quotas';
import { getProject } from '../projects/store';
import {
  costliest,
  dependents,
  latestGeneration,
  type StoredGeneration,
  saveGeneration,
} from './store';

const Id = z.object({ id: z.uuid() });

const view = (stored: StoredGeneration, currentVersion: number): BlueprintView => ({
  generation: stored.generation,
  briefVersion: stored.briefVersion,
  briefChanged: stored.briefVersion !== currentVersion,
  createdAt: stored.createdAt.toISOString(),
  assumptions: stored.assumptions,
  options: stored.options,
});

/** Architecture options from a confirmed brief and registry facts; no model call. */
export function registerBlueprintRoutes(
  app: App,
  deps: { db: Database; now: () => Date; quotas: Quotas },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const notFound = (request: FastifyRequest, reply: FastifyReply) =>
    reply.code(404).send(errorBody('not_found', 'Not found.', request.id));

  app.post(
    '/v1/projects/:id/blueprint',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Id } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      if (project.status !== 'confirmed') {
        return reply
          .code(409)
          .send(
            errorBody(
              'not_confirmed',
              'Confirm the requirements before designing options.',
              request.id,
            ),
          );
      }
      const quota = await deps.quotas.check('designsPerDay', viewer.workspaceId);
      if (quota) return reply.code(409).send(errorBody('quota_reached', quota.message, request.id));
      const now = deps.now();
      const pool = await candidateModels(deps.db, {}, now);
      const blueprint = buildBlueprint({
        brief: project.brief,
        components: decompose(project.brief),
        candidates: (needs) => pool.filter((c) => meets(c, needs)),
        now,
      });
      // Every price in an explanation must be the registry's; an option that fails is not saved.
      const grounded = blueprint.options.filter((option) =>
        option.choices.every(
          (c) =>
            checkGrounding(c.why, c.model ? [c.model.inputPerM, c.model.outputPerM] : []).length ===
            0,
        ),
      );
      if (grounded.length !== blueprint.options.length) {
        request.log.error(
          { dropped: blueprint.options.length - grounded.length },
          'ungrounded options dropped',
        );
      }
      if (grounded.length === 0) throw new Error('no grounded architecture option');
      await saveGeneration(
        deps.db,
        viewer.workspaceId,
        project.id,
        viewer.userId,
        project.version,
        {
          ...blueprint,
          options: grounded,
        },
      );
      const stored = await latestGeneration(deps.db, viewer.workspaceId, project.id);
      return stored
        ? reply.code(201).send(view(stored, project.version))
        : notFound(request, reply);
    },
  );

  app.get(
    '/v1/projects/:id/blueprint',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      const stored = await latestGeneration(deps.db, viewer.workspaceId, project.id);
      return stored ? view(stored, project.version) : notFound(request, reply);
    },
  );

  app.get(
    '/v1/projects/:id/blueprint/:architectureId/dependents',
    {
      preHandler: requireViewer,
      schema: {
        params: z.object({ id: z.uuid(), architectureId: z.uuid() }),
        querystring: z.object({ key: z.string().min(1).max(300) }),
      },
    },
    async (request) => {
      const workspaceId = viewerOf(request).workspaceId;
      return {
        dependents: await dependents(
          deps.db,
          workspaceId,
          request.params.architectureId,
          request.query.key,
        ),
        costliest: await costliest(deps.db, workspaceId, request.params.architectureId),
      };
    },
  );
}
