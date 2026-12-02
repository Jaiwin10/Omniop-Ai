import {
  DeleteAccountRequest,
  MeResponse,
  normalizeEmail,
  PrivacySettings,
  PrivacyUpdate,
  ViewerResponse,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import type { OmniopAuth } from '../auth/auth';
import { viewerOf } from '../auth/viewer';
import { deleteAccount, FRESH_SESSION_MS } from './delete';
import { buildExport, loadExportRecords } from './export';
import { getMe } from './me';
import { setUsageLearning } from './privacy';

export function registerMeRoutes(
  app: App,
  deps: { db: Database; auth: OmniopAuth; now: () => Date },
): void {
  const { requireViewer, optionalViewer, requireSameOrigin } = app.guards;

  // Public on purpose: pages ask this on every view, and "nobody" is a normal answer, not a 401.
  app.get(
    '/v1/viewer',
    { preHandler: optionalViewer, schema: { response: { 200: ViewerResponse } } },
    async (request) => ({
      viewer: request.viewer ? await getMe(deps.db, request.viewer) : null,
    }),
  );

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

  app.get('/v1/me/export', { preHandler: requireViewer }, async (request, reply) => {
    const now = deps.now();
    const document = buildExport(await loadExportRecords(deps.db, viewerOf(request).userId), now);
    return reply
      .header('content-type', 'application/json; charset=utf-8')
      .header(
        'content-disposition',
        `attachment; filename="omniop-data-${now.toISOString().slice(0, 10)}.json"`,
      )
      .header('cache-control', 'no-store')
      .send(JSON.stringify(document, null, 2));
  });

  app.delete(
    '/v1/me',
    { preHandler: [requireSameOrigin, requireViewer], schema: { body: DeleteAccountRequest } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      if (normalizeEmail(request.body.confirmEmail) !== viewer.email) {
        return reply
          .code(400)
          .send(
            errorBody(
              'confirmation_mismatch',
              'That is not the email of this account.',
              request.id,
            ),
          );
      }
      if (deps.now().getTime() - viewer.sessionCreatedAt.getTime() > FRESH_SESSION_MS) {
        return reply
          .code(403)
          .send(
            errorBody(
              'session_not_fresh',
              'For your safety, sign in again to confirm.',
              request.id,
            ),
          );
      }
      await deleteAccount(deps.db, { userId: viewer.userId, email: viewer.email });
      const { name, attributes } = (await deps.auth.$context).authCookies.sessionToken;
      return reply
        .header(
          'set-cookie',
          `${name}=; Max-Age=0; Path=${attributes.path ?? '/'}; HttpOnly; SameSite=Lax${attributes.secure ? '; Secure' : ''}`,
        )
        .code(204)
        .send();
    },
  );
}
