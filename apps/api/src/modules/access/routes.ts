import type { ServerEnv } from '@omniop/config';
import {
  InviteCreated,
  InviteCreateRequest,
  InviteList,
  WaitlistAccepted,
  WaitlistList,
  WaitlistRequest,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { inviteEmail, type Mailer, waitlistConfirmationEmail } from '@omniop/mail';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { createOrRenewInvite, listInvites, revokeInvite } from './invites';
import { joinWaitlist, listWaitlist } from './waitlist';

export function registerAccessRoutes(
  app: App,
  deps: { db: Database; env: ServerEnv; mailer: Mailer; now: () => Date },
): void {
  const { requireViewer, requireAdmin, requireSameOrigin } = app.guards;
  const { db, env, mailer, now } = deps;

  app.post(
    '/v1/waitlist',
    {
      preHandler: requireSameOrigin,
      config: { rateLimit: { max: 5, timeWindow: 60_000 } },
      schema: { body: WaitlistRequest, response: { 202: WaitlistAccepted } },
    },
    async (request, reply) => {
      const { email, note } = request.body;
      const { created } = await joinWaitlist(db, { email, note: note || null });
      if (created) {
        // Not awaited: a new and an already-listed address answer in the same time.
        mailer.send(waitlistConfirmationEmail({ to: email })).catch((error: unknown) => {
          request.log.error(
            { error: error instanceof Error ? error.name : 'unknown' },
            'email failed',
          );
        });
      }
      return reply.code(202).send({ status: 'received' as const });
    },
  );

  app.get(
    '/v1/admin/waitlist',
    { preHandler: [requireViewer, requireAdmin], schema: { response: { 200: WaitlistList } } },
    async () => ({ entries: await listWaitlist(db) }),
  );

  app.get(
    '/v1/admin/invites',
    { preHandler: [requireViewer, requireAdmin], schema: { response: { 200: InviteList } } },
    async () => ({ invites: await listInvites(db, now()) }),
  );

  app.post(
    '/v1/admin/invites',
    {
      preHandler: [requireSameOrigin, requireViewer, requireAdmin],
      schema: {
        body: InviteCreateRequest,
        response: { 200: InviteCreated, 201: InviteCreated },
      },
    },
    async (request, reply) => {
      const { invite, created } = await createOrRenewInvite(db, {
        email: request.body.email,
        invitedBy: viewerOf(request).userId,
        now: now(),
      });
      const signInUrl = `${env.webOrigin}/sign-in?email=${encodeURIComponent(invite.email)}`;
      let emailSent = false;
      if (mailer.available) {
        try {
          await mailer.send(inviteEmail({ to: invite.email, signInUrl }));
          emailSent = true;
        } catch (error) {
          request.log.error(
            { error: error instanceof Error ? error.name : 'unknown' },
            'email failed',
          );
        }
      }
      const body: InviteCreated = { ...invite, emailSent };
      return reply.code(created ? 201 : 200).send(body);
    },
  );

  app.delete(
    '/v1/admin/invites/:id',
    {
      preHandler: [requireSameOrigin, requireViewer, requireAdmin],
      schema: { params: z.object({ id: z.uuid() }) },
    },
    async (request, reply) => {
      const outcome = await revokeInvite(db, request.params.id, now());
      if (outcome === 'not_found') {
        return reply
          .code(404)
          .send(errorBody('not_found', 'That invite does not exist.', request.id));
      }
      if (outcome === 'already_used') {
        return reply
          .code(409)
          .send(errorBody('invite_already_used', 'This invite has already been used.', request.id));
      }
      return reply.code(204).send();
    },
  );
}
