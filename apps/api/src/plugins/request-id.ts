import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { App } from '../app';

const VALID_REQUEST_ID = /^[A-Za-z0-9_-]{8,128}$/;

/** Reuses a well-formed incoming `x-request-id` (for tracing across services), else mints one. */
export function generateRequestId(request: IncomingMessage): string {
  const incoming = request.headers['x-request-id'];
  return typeof incoming === 'string' && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

/** Echoes the request id on every response, including errors and 404s. */
export function registerRequestIdHeader(app: App): void {
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });
}
