import type { FastifyRateLimitStore, FastifyRateLimitStoreCtor } from '@fastify/rate-limit';

/** The part of a pg.Pool this needs. */
type Pool = {
  query<Row>(sql: string, values?: unknown[]): Promise<{ rows: Row[] }>;
};

export type Hit = { count: number; ttlMs: number };

/** Counts one request in a fixed window, atomically, on the database's clock. */
const HIT = `
  insert into rate_limits as r (key, count, reset_at)
  values ($1, 1, now() + make_interval(secs => $2::double precision / 1000))
  on conflict (key) do update set
    count = case when r.reset_at <= now() then 1 else r.count + 1 end,
    reset_at = case
      when r.reset_at <= now() then now() + make_interval(secs => $2::double precision / 1000)
      else r.reset_at
    end
  returning count, greatest(0, ceil(extract(epoch from (reset_at - now())) * 1000))::bigint as ttl_ms`;

const PRUNE = `delete from rate_limits where key in (
  select key from rate_limits where reset_at < now() - interval '1 minute' limit 5000)`;

const PRUNE_EVERY_MS = 60_000;

/**
 * Rate-limit counters kept in PostgreSQL, so every API instance enforces the same limit
 * (KI-13, KI-21). One statement per request; expired windows are pruned at most once a minute.
 */
export function createPgRateCounter(pool: Pool, now: () => number = Date.now) {
  let lastPrune = 0;
  return {
    async hit(key: string, windowMs: number): Promise<Hit> {
      if (now() - lastPrune > PRUNE_EVERY_MS) {
        lastPrune = now();
        pool.query(PRUNE).catch(() => {});
      }
      const { rows } = await pool.query<{ count: number; ttl_ms: string }>(HIT, [key, windowMs]);
      const row = rows[0];
      if (!row) throw new Error('rate limit counter returned no row');
      return { count: row.count, ttlMs: Number(row.ttl_ms) };
    },
  };
}

export type RateCounter = ReturnType<typeof createPgRateCounter>;

/**
 * A store class for @fastify/rate-limit. Route-level limits get their own counters through
 * `child`, named by method and URL, like the plugin's Redis store.
 */
export function pgRateLimitStore(counter: RateCounter): FastifyRateLimitStoreCtor {
  class PgStore implements FastifyRateLimitStore {
    readonly prefix: string;
    constructor(_options?: unknown, prefix = 'api:') {
      this.prefix = prefix;
    }
    incr(
      key: string,
      callback: (error: Error | null, result?: { current: number; ttl: number }) => void,
      timeWindow: number,
    ): void {
      counter.hit(`${this.prefix}${key}`, timeWindow).then(
        (hit) => callback(null, { current: hit.count, ttl: hit.ttlMs }),
        (error: Error) => callback(error),
      );
    }
    child(routeOptions: Parameters<FastifyRateLimitStore['child']>[0]): FastifyRateLimitStore {
      // At runtime the plugin passes the route as `routeInfo` (its own Redis store reads it so).
      const route = (routeOptions as unknown as { routeInfo?: { method?: unknown; url?: string } })
        .routeInfo;
      return new PgStore(undefined, `api:${String(route?.method ?? '')}${route?.url ?? ''}:`);
    }
  }
  return PgStore;
}

/** Better Auth's custom rate-limit storage on the same counters, under an `auth:` prefix. */
export function betterAuthRateStorage(counter: RateCounter) {
  return {
    async consume(key: string, rule: { window: number; max: number }) {
      const hit = await counter.hit(`auth:${key}`, rule.window * 1000);
      return hit.count <= rule.max
        ? { allowed: true as const, retryAfter: null }
        : { allowed: false as const, retryAfter: Math.max(1, Math.ceil(hit.ttlMs / 1000)) };
    },
  };
}
