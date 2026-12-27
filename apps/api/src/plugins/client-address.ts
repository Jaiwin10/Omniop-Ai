import { isIP } from 'node:net';
import type { FastifyInstance } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    /** The visitor's address, as far as the configured proxies can be trusted to tell it. */
    clientAddress: string;
  }
}

/**
 * Works out each visitor's address once, before any limit counts the request. Some hosts put
 * several proxies in front (Render: Cloudflare, then its own), so the last X-Forwarded-For entry
 * is a proxy shared by everyone, and the first one can be made up by the visitor. Such hosts name
 * a header their edge always sets itself (`CLIENT_IP_HEADER`); without one, `request.ip` decides
 * from `TRUST_PROXY` (KI-127).
 */
export function registerClientAddress(app: FastifyInstance, headerName: string | null): void {
  app.decorateRequest('clientAddress', '');
  app.addHook('onRequest', async (request) => {
    const value = headerName ? request.headers[headerName] : undefined;
    request.clientAddress = typeof value === 'string' && isIP(value) ? value : request.ip;
  });
}
