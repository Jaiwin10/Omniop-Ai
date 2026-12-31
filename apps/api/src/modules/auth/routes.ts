import type { ServerEnv } from '@omniop/config';
import { SignInMethods } from '@omniop/contracts';
import type { DevMailbox, Mailer } from '@omniop/mail';
import { z } from 'zod';
import type { App } from '../../app';
import { CLIENT_ADDRESS_HEADER, type OmniopAuth } from './auth';
import type { Guards } from './viewer';

/** Request headers that describe the hop to this server, not the browser's request. */
const HOP_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'content-length',
]);
const RESPONSE_SKIP = new Set(['set-cookie', 'content-length', 'transfer-encoding']);

const isDevMailbox = (mailer: Mailer): mailer is DevMailbox => 'messagesFor' in mailer;

export function registerAuthRoutes(
  app: App,
  deps: { auth: OmniopAuth; env: ServerEnv; mailer: Mailer; guards: Guards },
): void {
  const { auth, env, mailer, guards } = deps;

  // Better Auth handles everything under /v1/auth. The web proxy strips /api, so the public URL
  // is rebuilt here: Better Auth then sees the request exactly as the browser sent it.
  app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'string' }, (_request, body, done) =>
      done(null, body),
    );
    scope.route({
      method: ['GET', 'POST'],
      url: '/v1/auth/*',
      schema: { hide: true },
      // Every change (sending a code, signing in or out) must come from our own web origin.
      preHandler: guards.requireSameOrigin,
      handler: async (request, reply) => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(request.headers)) {
          if (value === undefined || HOP_HEADERS.has(name)) continue;
          for (const item of Array.isArray(value) ? value : [value]) headers.append(name, item);
        }
        // Better Auth counts sign-in attempts by this address, and keeps it with the session.
        headers.set(CLIENT_ADDRESS_HEADER, request.clientAddress);
        const body =
          typeof request.body === 'string' && request.body.length > 0 ? request.body : undefined;
        const response = await auth.handler(
          new Request(`${env.webOrigin}/api${request.url}`, {
            method: request.method,
            headers,
            body,
          }),
        );
        reply.status(response.status);
        response.headers.forEach((value, name) => {
          if (!RESPONSE_SKIP.has(name)) reply.header(name, value);
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) reply.header('set-cookie', cookies);
        return reply.send(Buffer.from(await response.arrayBuffer()));
      },
    });
  });

  app.get(
    '/v1/sign-in-methods',
    { schema: { response: { 200: SignInMethods } } },
    async (): Promise<SignInMethods> => ({
      email: mailer.available,
      google: Boolean(env.oauth.google),
      github: Boolean(env.oauth.github),
      signup: env.signupMode,
    }),
  );

  // Development and tests only: read the codes and invites the mailbox has kept.
  if (env.nodeEnv !== 'production' && env.mailTransport === 'dev' && isDevMailbox(mailer)) {
    app.get(
      '/v1/dev/mailbox',
      { schema: { hide: true, querystring: z.object({ to: z.string().min(1) }) } },
      async (request) => ({ messages: mailer.messagesFor(request.query.to) }),
    );
  }
}
