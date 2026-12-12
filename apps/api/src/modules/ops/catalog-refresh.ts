import { createHash, timingSafeEqual } from 'node:crypto';
import { type Database, registryRuns } from '@omniop/db';
import {
  applyVerifiedValues,
  ingestAll,
  type Loader,
  refreshRates,
  VERIFIED_VALUES,
} from '@omniop/registry';
import { checkWatches } from '@omniop/watch';
import { eq, max } from 'drizzle-orm';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';

/** How old the catalogue may get before a scheduled call refreshes it (as the worker's start-up refresh). */
export const CATALOG_MAX_AGE_HOURS = 20;

const digest = (value: string) => createHash('sha256').update(value).digest();
const sameSecret = (given: string, expected: string) =>
  timingSafeEqual(digest(given), digest(expected));

/**
 * `POST /v1/internal/catalog-refresh`: on hosts that only run while answering a request (Cloud
 * Run's free tier), a daily scheduler call does what the worker does elsewhere: refresh the model
 * catalogue if it is over 20 hours old, apply checked values and re-check watched options. The
 * work happens inside the request so the host keeps the CPU on. Off unless CATALOG_REFRESH_TOKEN
 * is set; the caller sends it as a bearer token.
 */
export function registerCatalogRefreshRoute(
  app: App,
  deps: { db: Database; now: () => Date; token?: string; load?: Loader },
): void {
  let running = false;
  app.post(
    '/v1/internal/catalog-refresh',
    { config: { rateLimit: { max: 6, timeWindow: 60_000 } } },
    async (request, reply) => {
      const token = deps.token;
      if (!token) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      const given = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1] ?? '';
      if (!sameSecret(given, token)) {
        return reply
          .code(401)
          .header('WWW-Authenticate', 'Bearer realm="omniop"')
          .send(errorBody('unauthorized', 'A valid refresh token is required.', request.id));
      }
      if (running) {
        return reply
          .code(409)
          .send(errorBody('already_running', 'A refresh is already running.', request.id));
      }
      running = true;
      try {
        const [latest] = await deps.db
          .select({ at: max(registryRuns.finishedAt) })
          .from(registryRuns)
          .where(eq(registryRuns.status, 'succeeded'));
        const now = deps.now();
        const at = latest?.at ?? null;
        if (at && now.getTime() - at.getTime() <= CATALOG_MAX_AGE_HOURS * 3_600_000) {
          return { status: 'fresh' as const, lastRefreshedAt: at.toISOString() };
        }
        const outcomes = await ingestAll(deps.db, {
          now,
          ...(deps.load ? { load: deps.load } : {}),
        });
        for (const outcome of outcomes) {
          if (outcome.status === 'succeeded') {
            request.log.info({ source: outcome.sourceId }, 'catalog source ingested');
          } else {
            request.log.warn(
              { source: outcome.sourceId, reason: outcome.reason },
              'catalog source failed',
            );
          }
        }
        const verified = await applyVerifiedValues(deps.db, VERIFIED_VALUES, deps.now());
        const watches = await checkWatches(deps.db, deps.now());
        // Official exchange rates, to compare budgets in other currencies (KI-92).
        const rates = await refreshRates(deps.db, deps.now());
        request.log.info({ verified, watches, rates }, 'scheduled catalog refresh finished');
        return {
          status: 'refreshed' as const,
          sources: outcomes.map((o) => ({ source: o.sourceId, status: o.status })),
        };
      } finally {
        running = false;
      }
    },
  );
}
