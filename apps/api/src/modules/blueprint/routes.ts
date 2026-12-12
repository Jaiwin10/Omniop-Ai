import type { Database } from '@omniop/db';
import { latestRates } from '@omniop/registry';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import type { Quotas } from '../plans/quotas';
import { getProject } from '../projects/store';
import { blueprintView, designOptions } from './design';
import { costliest, dependents, latestGeneration } from './store';

const Id = z.object({ id: z.uuid() });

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
      const result = await designOptions({ ...deps, log: request.log }, viewer, project);
      if (!result.ok) {
        return reply.code(409).send(errorBody(result.code, result.message, request.id));
      }
      return reply.code(201).send(result.view);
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
      if (!stored) return notFound(request, reply);
      return blueprintView(stored, project, await latestRates(deps.db));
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
