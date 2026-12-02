import type { ApiErrorBody } from '@omniop/contracts';
import type { FastifyError } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import type { App } from '../app';

const CLIENT_ERROR_CODES: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  406: 'not_acceptable',
  409: 'conflict',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'rate_limited',
};

export function errorBody(code: string, message: string, requestId: string): ApiErrorBody {
  return { error: { code, message, requestId } };
}

/** Thrown by the rate limiter; rendered by the error handler as `rate_limited`. */
export function tooManyRequests(): Error & { statusCode: number } {
  return Object.assign(new Error('Too many requests'), { statusCode: 429 });
}

/**
 * Every error leaves the API as ApiErrorBody. Server errors never expose internals in production;
 * stacks are never sent. Unexpected errors are logged with the request id for investigation.
 */
export function registerErrorHandling(app: App, options: { exposeErrors: boolean }): void {
  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error) || error.validation) {
      return reply
        .status(400)
        .send(
          errorBody(
            'invalid_request',
            'The request is invalid. Check the fields and try again.',
            request.id,
          ),
        );
    }

    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      const message =
        status === 429 ? 'Too many requests. Please wait a moment and try again.' : error.message;
      return reply
        .status(status)
        .send(errorBody(CLIENT_ERROR_CODES[status] ?? 'request_error', message, request.id));
    }

    request.log.error({ err: error }, 'unhandled error');
    return reply
      .status(500)
      .send(
        errorBody(
          'internal_error',
          options.exposeErrors ? error.message : 'Internal server error',
          request.id,
        ),
      );
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .send(errorBody('not_found', 'The requested resource does not exist.', request.id)),
  );
}
