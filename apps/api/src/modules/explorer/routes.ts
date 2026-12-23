import {
  ApiErrorBody,
  CompareQuery,
  ExploreQuery,
  FindModelsQuery,
  FoundModels,
  ModelComparison,
  ModelDetail,
  ModelList,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { exploreModels, findModels, modelDetail } from '@omniop/registry';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';

/** `provider/model-key`, where the key itself may contain slashes. */
const splitId = (id: string) => {
  const [provider, ...rest] = id.split('/');
  return { provider: provider ?? '', model: rest.join('/') };
};

/**
 * The model explorer: facts from the registry only, each with its status, sources and dates.
 * Public (ADR-071): nothing here is about a person. The per-address rate limit applies.
 */
export function registerExplorerRoutes(app: App, deps: { db: Database; now: () => Date }): void {
  app.get(
    '/v1/models',
    {
      schema: { querystring: ExploreQuery, response: { 200: ModelList } },
    },
    async (request) => exploreModels(deps.db, request.query, deps.now()),
  );

  // For checking code: only model names are sent, and only public facts come back.
  app.get(
    '/v1/models/find',
    { schema: { querystring: FindModelsQuery, response: { 200: FoundModels } } },
    async (request) => ({ models: await findModels(deps.db, request.query.name, deps.now()) }),
  );

  app.get(
    '/v1/models/compare',
    {
      schema: {
        querystring: CompareQuery,
        response: { 200: ModelComparison, 400: ApiErrorBody, 404: ApiErrorBody },
      },
    },
    async (request, reply) => {
      const ids = request.query.m;
      if (ids.length < 2 || ids.length > 4 || ids.some((id) => !splitId(id).model)) {
        return reply
          .code(400)
          .send(errorBody('invalid_request', 'Compare two to four models.', request.id));
      }
      const details = await Promise.all(
        ids.map((id) => {
          const { provider, model } = splitId(id);
          return modelDetail(deps.db, provider, model, deps.now());
        }),
      );
      if (details.some((detail) => detail === null)) {
        return reply.code(404).send(errorBody('not_found', 'A model was not found.', request.id));
      }
      return { models: details.filter((detail) => detail !== null) };
    },
  );

  app.get(
    '/v1/models/:provider/*',
    {
      schema: {
        params: z.object({ provider: z.string().max(100), '*': z.string().min(1).max(300) }),
        response: { 200: ModelDetail, 404: ApiErrorBody },
      },
    },
    async (request, reply) => {
      const detail = await modelDetail(
        deps.db,
        request.params.provider,
        request.params['*'],
        deps.now(),
      );
      return detail ?? reply.code(404).send(errorBody('not_found', 'Model not found.', request.id));
    },
  );
}
