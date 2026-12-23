import { TwinInputs, type TwinView } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { ASSUMED_USES } from '../economics/routes';
import { getProject } from '../projects/store';
import { getTwin, saveTwin, startingFor } from './store';

const Id = z.object({ id: z.uuid() });

/**
 * ChronoTwin's saved behaviours and limits. The months themselves are played in the browser: they
 * are arithmetic, so nothing here calls a model or costs anything.
 */
export function registerTwinRoutes(app: App, deps: { db: Database }): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const notFound = (request: FastifyRequest, reply: FastifyReply) =>
    reply.code(404).send(errorBody('not_found', 'Not found.', request.id));

  app.get(
    '/v1/projects/:id/twin',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      const saved = await getTwin(deps.db, workspaceId, project.id, project.brief);
      const view: TwinView = {
        inputs: saved ?? startingFor(project.brief),
        saved: saved !== null,
        usesPerPerson: project.brief.requestsPerUserPerMonth?.value ?? ASSUMED_USES,
      };
      return view;
    },
  );

  app.put(
    '/v1/projects/:id/twin',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Id, body: TwinInputs },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return notFound(request, reply);
      await saveTwin(deps.db, viewer.workspaceId, project.id, viewer.userId, request.body);
      const view: TwinView = {
        inputs: request.body,
        saved: true,
        usesPerPerson: project.brief.requestsPerUserPerMonth?.value ?? ASSUMED_USES,
      };
      return view;
    },
  );
}
