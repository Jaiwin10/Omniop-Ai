import { LivenessResponse, ReadinessResponse } from '@omniop/contracts';
import type { App } from '../app';
import { type ReadinessCheck, runReadiness } from '../readiness';

export type HealthRouteOptions = {
  version: string;
  readinessChecks: Record<string, ReadinessCheck>;
  readinessTimeoutMs: number;
  /** Latencies and details (such as the pgvector version) are shown only outside production. */
  publicDetails: boolean;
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
      const body = options.publicDetails
        ? result
        : {
            status: result.status,
            checks: Object.fromEntries(
              Object.entries(result.checks).map(([name, check]) => [
                name,
                { status: check.status },
              ]),
            ),
          };
      return reply.status(result.status === 'ready' ? 200 : 503).send(body);
    },
  );
}
