import { LivenessResponse, ReadinessResponse } from '@omniop/contracts';
import type { App } from '../app';
import { type ReadinessCheck, runReadiness } from '../readiness';

export type HealthRouteOptions = {
  version: string;
  readinessChecks: Record<string, ReadinessCheck>;
  readinessTimeoutMs: number;
};

/** Liveness (process is up) and readiness (dependencies usable). Exempt from rate limits. */
export function registerHealthRoutes(app: App, options: HealthRouteOptions): void {
  app.get(
    '/v1/health',
    {
      config: { rateLimit: false },
      schema: { tags: ['system'], summary: 'Liveness', response: { 200: LivenessResponse } },
    },
    async () => ({
      status: 'ok' as const,
      service: 'api',
      version: options.version,
      time: new Date().toISOString(),
    }),
  );

  app.get(
    '/v1/health/ready',
    {
      config: { rateLimit: false },
      schema: {
        tags: ['system'],
        summary: 'Readiness',
        response: { 200: ReadinessResponse, 503: ReadinessResponse },
      },
    },
    async (_request, reply) => {
      const result = await runReadiness(options.readinessChecks, options.readinessTimeoutMs);
      return reply.status(result.status === 'ready' ? 200 : 503).send(result);
    },
  );
}
