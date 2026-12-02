import {
  DisputeList,
  DisputeQuery,
  OfferingList,
  OfferingQuery,
  RegistryRunList,
  ResolveDisputeRequest,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import {
  InvalidValueError,
  listOpenDisputes,
  listRuns,
  resolveDispute,
  searchOfferings,
} from '@omniop/registry';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';

export function registerRegistryRoutes(app: App, deps: { db: Database; now: () => Date }): void {
  const { requireViewer, requireAdmin, requireSameOrigin } = app.guards;
  const admin = [requireViewer, requireAdmin];

  app.get(
    '/v1/registry/offerings',
    {
      preHandler: requireViewer,
      schema: { querystring: OfferingQuery, response: { 200: OfferingList } },
    },
    async (request) => searchOfferings(deps.db, { ...request.query, now: deps.now() }),
  );

  app.get(
    '/v1/admin/registry/runs',
    { preHandler: admin, schema: { response: { 200: RegistryRunList } } },
    async () => listRuns(deps.db),
  );

  app.get(
    '/v1/admin/registry/disputes',
    { preHandler: admin, schema: { querystring: DisputeQuery, response: { 200: DisputeList } } },
    async (request) => listOpenDisputes(deps.db, request.query),
  );

  app.post(
    '/v1/admin/registry/disputes/:id/resolve',
    {
      preHandler: [requireSameOrigin, ...admin],
      schema: { params: z.object({ id: z.uuid() }), body: ResolveDisputeRequest },
    },
    async (request, reply) => {
      try {
        const outcome = await resolveDispute(deps.db, {
          disputeId: request.params.id,
          ...request.body,
          userId: viewerOf(request).userId,
          now: deps.now(),
        });
        if (outcome === 'not_found') {
          return reply
            .code(404)
            .send(errorBody('not_found', 'That dispute does not exist.', request.id));
        }
        if (outcome === 'not_open') {
          return reply
            .code(409)
            .send(errorBody('dispute_not_open', 'This dispute is already resolved.', request.id));
        }
        return { status: 'resolved' as const };
      } catch (error) {
        if (error instanceof InvalidValueError) {
          return reply
            .code(400)
            .send(errorBody('invalid_value', 'That value does not fit this field.', request.id));
        }
        throw error;
      }
    },
  );
}
