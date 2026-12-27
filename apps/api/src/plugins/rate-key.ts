import { createHash } from 'node:crypto';
import type { FastifyRequest } from 'fastify';

const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?omniop\.session_token=([^;]+)/;

/**
 * Who a request counts against: the signed-in person (a hash of the session cookie, so no token
 * is kept as-is) or, without a session, the client address. Behind the web proxy every request
 * shares one address (KI-39), so per-person keys keep one person's traffic from limiting others.
 */
export function rateLimitKey(request: FastifyRequest): string {
  const token = SESSION_COOKIE.exec(request.headers.cookie ?? '')?.[1];
  return token
    ? `session:${createHash('sha256').update(token).digest('hex')}`
    : request.clientAddress;
}
