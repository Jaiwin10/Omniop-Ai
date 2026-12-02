import { MeResponse, PrivacySettings, PrivacyUpdate } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { App } from '../../app';
import { viewerOf } from '../auth/viewer';
import { getMe } from './me';
import { setUsageLearning } from './privacy';

export function registerMeRoutes(app: App, deps: { db: Database; now: () => Date }): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.get(
    '/v1/me',
    { preHandler: requireViewer, schema: { response: { 200: MeResponse } } },
    async (request) => getMe(deps.db, viewerOf(request)),
  );

  app.patch(
    '/v1/me/privacy',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { body: PrivacyUpdate, response: { 200: PrivacySettings } },
    },
    async (request) =>
      setUsageLearning(deps.db, viewerOf(request).userId, request.body.usageLearning, deps.now()),
  );
}
