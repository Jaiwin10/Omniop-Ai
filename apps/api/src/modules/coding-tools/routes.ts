import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  AccessKeysResponse,
  ApiErrorBody,
  CreateAccessKeyRequest,
  CreatedAccessKey,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import type { CatalogLookups } from '../chat/tools';
import {
  authenticateKey,
  bearerKey,
  createAccessKey,
  hashKey,
  listAccessKeys,
  revokeAccessKey,
} from './keys';
import { createMcpServer } from './mcp';

const KeyParams = z.object({ id: z.uuid() });

/** Access keys (managed in the account page) and the MCP endpoint coding tools call with one. */
export function registerCodingToolRoutes(
  app: App,
  deps: { db: Database; now: () => Date; catalog: CatalogLookups; version: string },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.get(
    '/v1/me/access-keys',
    { preHandler: requireViewer, schema: { response: { 200: AccessKeysResponse } } },
    async (request, reply) => {
      reply.header('cache-control', 'no-store');
      return { keys: await listAccessKeys(deps.db, viewerOf(request).userId) };
    },
  );

  app.post(
    '/v1/me/access-keys',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: {
        body: CreateAccessKeyRequest,
        response: { 201: CreatedAccessKey, 409: ApiErrorBody },
      },
    },
    async (request, reply) => {
      const made = await createAccessKey(deps.db, viewerOf(request).userId, request.body.name);
      if (made === 'too_many') {
        return reply
          .code(409)
          .send(
            errorBody(
              'too_many_keys',
              'You have the most keys allowed. Revoke one you no longer use first.',
              request.id,
            ),
          );
      }
      reply.header('cache-control', 'no-store');
      return reply.code(201).send(made);
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/v1/me/access-keys/:id',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: KeyParams },
    },
    async (request, reply) => {
      const revoked = await revokeAccessKey(
        deps.db,
        viewerOf(request).userId,
        request.params.id,
        deps.now(),
      );
      if (!revoked) {
        return reply.code(404).send(errorBody('not_found', 'That key was not found.', request.id));
      }
      return reply.code(204).send();
    },
  );

  async function requireAccessKey(request: FastifyRequest, reply: FastifyReply) {
    const key = bearerKey(request.headers.authorization);
    const owner = key ? await authenticateKey(deps.db, key, deps.now()) : null;
    if (!owner) {
      return reply
        .code(401)
        .header('www-authenticate', 'Bearer realm="omniop"')
        .send(
          errorBody(
            'unauthorized',
            'Add a valid Omniop access key: Authorization: Bearer omk_… (make one on your account page).',
            request.id,
          ),
        );
    }
  }

  // Counted per key (hashed), so one busy tool cannot use up another person's allowance.
  const perKey = {
    rateLimit: {
      keyGenerator: (request: FastifyRequest) => {
        const key = bearerKey(request.headers.authorization);
        return key ? `key:${hashKey(key)}` : request.ip;
      },
    },
  };

  // Stateless Streamable HTTP: every request gets its own server, so nothing is kept between calls.
  app.post(
    '/v1/mcp',
    { preHandler: requireAccessKey, config: perKey, schema: { hide: true } },
    async (request, reply) => {
      const server = createMcpServer(deps.catalog, deps.version);
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
      });
      reply.raw.on('close', () => {
        void transport.close();
        void server.close();
      });
      reply.hijack();
      await server.connect(transport);
      await transport.handleRequest(request.raw, reply.raw, request.body);
    },
  );

  // No server-to-client stream and no sessions to end in stateless mode.
  for (const method of ['GET', 'DELETE'] as const) {
    app.route({
      method,
      url: '/v1/mcp',
      schema: { hide: true },
      handler: async (request, reply) =>
        reply
          .code(405)
          .header('allow', 'POST')
          .send(errorBody('method_not_allowed', 'Send MCP requests with POST.', request.id)),
    });
  }
}
