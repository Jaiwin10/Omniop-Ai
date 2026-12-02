import type { ServerEnv } from '@omniop/config';
import { normalizeEmail } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { errorBody } from '../../plugins/errors';
import type { OmniopAuth } from './auth';
import { personalWorkspaceId } from './workspace';

/** Who is asking, resolved from the session. Workspace ids never come from the client. */
export type Viewer = {
  userId: string;
  email: string;
  isAdmin: boolean;
  workspaceId: string;
  sessionCreatedAt: Date;
};

export type Guard = (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
export type Guards = { requireViewer: Guard; requireAdmin: Guard; requireSameOrigin: Guard };

declare module 'fastify' {
  interface FastifyRequest {
    viewer: Viewer | null;
  }
  interface FastifyInstance {
    guards: Guards;
  }
}

/** The viewer of a route guarded by requireViewer. */
export function viewerOf(request: FastifyRequest): Viewer {
  if (!request.viewer) throw new Error('this route must run requireViewer first');
  return request.viewer;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createGuards(deps: { auth: OmniopAuth; db: Database; env: ServerEnv }): Guards {
  return {
    async requireViewer(request, reply) {
      const session = await deps.auth.api.getSession({
        headers: fromNodeHeaders(request.headers),
      });
      if (!session) {
        return reply
          .code(401)
          .send(errorBody('unauthorized', 'Please sign in to continue.', request.id));
      }
      request.viewer = {
        userId: session.user.id,
        email: session.user.email,
        isAdmin: deps.env.adminEmails.includes(normalizeEmail(session.user.email)),
        workspaceId: await personalWorkspaceId(deps.db, session.user.id),
        sessionCreatedAt: new Date(session.session.createdAt),
      };
    },
    async requireAdmin(request, reply) {
      if (!request.viewer?.isAdmin) {
        return reply
          .code(403)
          .send(errorBody('forbidden', "You don't have access to this.", request.id));
      }
    },
    /** Cookie-authenticated changes must come from our own web origin (CSRF defence). */
    async requireSameOrigin(request, reply) {
      if (SAFE_METHODS.has(request.method)) return;
      if (request.headers.origin !== deps.env.webOrigin) {
        return reply
          .code(403)
          .send(
            errorBody(
              'forbidden_origin',
              'This request came from another site and was refused.',
              request.id,
            ),
          );
      }
    },
  };
}
