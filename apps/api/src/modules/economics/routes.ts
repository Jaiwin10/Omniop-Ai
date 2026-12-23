import {
  DEFAULT_ECONOMICS,
  EconomicsInputs,
  type EconomicsView,
  type ProjectBrief,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { getProject } from '../projects/store';
import { getEconomics, saveEconomics } from './store';

const Id = z.object({ id: z.uuid() });
/** The blueprint's assumption when the brief does not say (spec §12, ADR-038). */
export const ASSUMED_USES = 20;

const uses = (brief: ProjectBrief) =>
  brief.requestsPerUserPerMonth
    ? {
        usesPerPerson: brief.requestsPerUserPerMonth.value,
        usesOrigin: brief.requestsPerUserPerMonth.origin,
      }
    : { usesPerPerson: ASSUMED_USES, usesOrigin: 'assumed' as const };

/** A project's own business figures for the unit economics simulator. */
export function registerEconomicsRoutes(app: App, deps: { db: Database }): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.get(
    '/v1/projects/:id/economics',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      const saved = await getEconomics(deps.db, workspaceId, project.id);
      const view: EconomicsView = {
        inputs: saved ?? DEFAULT_ECONOMICS,
        saved: saved !== null,
        ...uses(project.brief),
      };
      return view;
    },
  );

  app.put(
    '/v1/projects/:id/economics',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Id, body: EconomicsInputs },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      await saveEconomics(deps.db, viewer.workspaceId, project.id, viewer.userId, request.body);
      const view: EconomicsView = { inputs: request.body, saved: true, ...uses(project.brief) };
      return view;
    },
  );
}
