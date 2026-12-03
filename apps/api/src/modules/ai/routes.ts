import { PauseRequest, SpendSummary } from '@omniop/contracts';
import type { SpendGuard } from '@omniop/spend';
import type { App } from '../../app';
import { viewerOf } from '../auth/viewer';

/** Admin view of Omniop's own AI spend, and the switch that pauses every AI call at once. */
export function registerAiRoutes(app: App, deps: { guard: SpendGuard }): void {
  const { requireViewer, requireAdmin, requireSameOrigin } = app.guards;

  app.get(
    '/v1/admin/ai/spend',
    { preHandler: [requireViewer, requireAdmin], schema: { response: { 200: SpendSummary } } },
    async () => deps.guard.summary(),
  );

  app.put(
    '/v1/admin/ai/pause',
    {
      preHandler: [requireSameOrigin, requireViewer, requireAdmin],
      schema: { body: PauseRequest, response: { 200: PauseRequest } },
    },
    async (request) => {
      await deps.guard.setPaused(request.body.paused, viewerOf(request).userId);
      return { paused: await deps.guard.isPaused() };
    },
  );
}
