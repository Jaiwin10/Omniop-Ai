import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import type { ServerEnv } from '@omniop/config';
import type { Logger } from '@omniop/observability';
import Fastify from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { registerErrorHandling, tooManyRequests } from './plugins/errors';
import { generateRequestId, registerRequestIdHeader } from './plugins/request-id';
import type { ReadinessCheck } from './readiness';
import { registerHealthRoutes } from './routes/health';

export type AppDeps = {
  env: ServerEnv;
  /** Structured logger; omit in tests for silence. */
  logger?: Logger;
  version: string;
  readinessChecks: Record<string, ReadinessCheck>;
};

function createInstance(logger: Logger | undefined) {
  return Fastify({
    ...(logger ? { loggerInstance: logger } : { logger: false }),
    genReqId: generateRequestId,
    requestIdHeader: false,
  }).withTypeProvider<ZodTypeProvider>();
}

export type App = ReturnType<typeof createInstance>;

/** Assembles the API without listening, so tests can inject requests and add routes. */
export async function buildApp(deps: AppDeps): Promise<App> {
  const app = createInstance(deps.logger);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registerRequestIdHeader(app);
  registerErrorHandling(app, { exposeErrors: deps.env.nodeEnv !== 'production' });

  await app.register(helmet);
  await app.register(rateLimit, {
    max: deps.env.rateLimitMax,
    timeWindow: deps.env.rateLimitWindowMs,
    errorResponseBuilder: () => tooManyRequests(),
  });
  await app.register(swagger, {
    openapi: { info: { title: 'Omniop API', version: deps.version } },
    transform: jsonSchemaTransform,
  });

  registerHealthRoutes(app, {
    version: deps.version,
    readinessChecks: deps.readinessChecks,
    readinessTimeoutMs: deps.env.readinessTimeoutMs,
  });
  app.get('/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());

  return app;
}
