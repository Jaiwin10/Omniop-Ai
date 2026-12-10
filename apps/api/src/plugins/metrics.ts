import type { FastifyInstance } from 'fastify';

type RouteStats = {
  count: number;
  clientErrors: number;
  serverErrors: number;
  durations: number[];
};
export type RouteMetrics = {
  route: string;
  count: number;
  clientErrors: number;
  serverErrors: number;
  p95Ms: number;
};

const WINDOW = 500;

declare module 'fastify' {
  interface FastifyInstance {
    metrics: { snapshot(): RouteMetrics[]; startedAt: Date };
  }
}

/**
 * Counts requests per route pattern (never the real path, query or body) since the process
 * started: totals, 4xx, 5xx and the 95th percentile of the last 500 durations.
 */
export function registerMetrics(app: FastifyInstance): void {
  const routes = new Map<string, RouteStats>();
  app.decorate('metrics', {
    startedAt: new Date(),
    snapshot() {
      return [...routes.entries()]
        .map(([route, s]) => {
          const sorted = [...s.durations].sort((a, b) => a - b);
          const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
          return {
            route,
            count: s.count,
            clientErrors: s.clientErrors,
            serverErrors: s.serverErrors,
            p95Ms: Math.round(p95),
          };
        })
        .sort((a, b) => b.count - a.count);
    },
  });
  app.addHook('onResponse', async (request, reply) => {
    const pattern = request.routeOptions.url;
    if (!pattern) return; // unmatched (404 for unknown paths): not a route
    const key = `${request.method} ${pattern}`;
    const stats = routes.get(key) ?? { count: 0, clientErrors: 0, serverErrors: 0, durations: [] };
    stats.count += 1;
    if (reply.statusCode >= 500) stats.serverErrors += 1;
    else if (reply.statusCode >= 400) stats.clientErrors += 1;
    stats.durations.push(reply.elapsedTime);
    if (stats.durations.length > WINDOW) stats.durations.shift();
    routes.set(key, stats);
  });
}
