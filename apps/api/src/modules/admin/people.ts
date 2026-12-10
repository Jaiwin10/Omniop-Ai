import type { ServerEnv } from '@omniop/config';
import { normalizeEmail } from '@omniop/contracts';
import { type Database, sessions, userSuspensions, users } from '@omniop/db';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';

const Id = z.object({ id: z.uuid() });

/** Admin actions on people: suspend (ends their sessions, blocks sign-in) and restore. */
export function registerPeopleRoutes(
  app: App,
  deps: { db: Database; env: ServerEnv; now: () => Date },
): void {
  const { requireViewer, requireAdmin, requireSameOrigin } = app.guards;
  const admin = [requireSameOrigin, requireViewer, requireAdmin];

  app.post(
    '/v1/admin/people/:id/suspend',
    { preHandler: admin, schema: { params: Id } },
    async (request, reply) => {
      const [person] = await deps.db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, request.params.id));
      if (!person) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      // Admin rights come from configuration; suspending an admin would be undone at next sign-in.
      if (deps.env.adminEmails.includes(normalizeEmail(person.email))) {
        return reply
          .code(409)
          .send(
            errorBody(
              'cannot_suspend_admin',
              'Admins are set in configuration and cannot be suspended here.',
              request.id,
            ),
          );
      }
      await deps.db.transaction(async (tx) => {
        await tx
          .insert(userSuspensions)
          .values({
            userId: request.params.id,
            suspendedBy: viewerOf(request).userId,
            createdAt: deps.now(),
          })
          .onConflictDoNothing();
        await tx.delete(sessions).where(eq(sessions.userId, request.params.id));
      });
      return { suspended: true };
    },
  );

  app.post(
    '/v1/admin/people/:id/restore',
    { preHandler: admin, schema: { params: Id } },
    async (request) => {
      await deps.db.delete(userSuspensions).where(eq(userSuspensions.userId, request.params.id));
      return { suspended: false };
    },
  );
}
