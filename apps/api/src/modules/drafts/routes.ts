import { DraftKey, DraftResponse, DraftUpdate } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { z } from 'zod';
import type { App } from '../../app';
import { viewerOf } from '../auth/viewer';
import { getDraft, putDraft } from './drafts';

const Params = z.object({ key: DraftKey });

export function registerDraftRoutes(app: App, deps: { db: Database; now: () => Date }): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.get(
    '/v1/drafts/:key',
    { preHandler: requireViewer, schema: { params: Params, response: { 200: DraftResponse } } },
    async (request) =>
      getDraft(deps.db, { workspaceId: viewerOf(request).workspaceId, key: request.params.key }),
  );

  app.put(
    '/v1/drafts/:key',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: Params, body: DraftUpdate, response: { 200: DraftResponse } },
    },
    async (request) => {
      const viewer = viewerOf(request);
      return putDraft(deps.db, {
        workspaceId: viewer.workspaceId,
        key: request.params.key,
        text: request.body.text,
        userId: viewer.userId,
        now: deps.now(),
      });
    },
  );
}
