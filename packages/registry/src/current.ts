import { type Database, registryCurrent, registryOfferings } from '@omniop/db';
import { sql } from 'drizzle-orm';
import { FIELDS, type Field, INTEGER_FIELDS, PRICE_FIELDS } from './fields';
import { type ObservationView, resolveValue } from './resolve';

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
const CHUNK = 1000;
const NUMERIC: readonly Field[] = [...PRICE_FIELDS, ...INTEGER_FIELDS];
const USABLE = new Set(['verified', 'agreed', 'single-source']);

/**
 * Recomputes the resolved value of every field of the given offerings (or all of them) from
 * their latest observations. Returns how many rows were written.
 */
export async function refreshCurrent(
  db: Database | Tx,
  offeringIds: readonly string[] | 'all',
  now: Date,
): Promise<number> {
  const ids =
    offeringIds === 'all'
      ? (await db.select({ id: registryOfferings.id }).from(registryOfferings)).map((r) => r.id)
      : [...new Set(offeringIds)];
  let written = 0;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const batch = ids.slice(i, i + CHUNK);
    const latest = await db.execute<{
      offering_id: string;
      field: string;
      source_id: string;
      value: string;
      first_seen_at: Date;
      last_confirmed_at: Date;
      kind: string;
    }>(sql`
      select distinct on (o.offering_id, o.field, o.source_id)
        o.offering_id, o.field, o.source_id, o.value, o.first_seen_at, o.last_confirmed_at, s.kind
      from registry_observations o join registry_sources s on s.id = o.source_id
      where o.offering_id = any(${`{${batch.join(',')}}`}::uuid[])
      order by o.offering_id, o.field, o.source_id, o.first_seen_at desc`);
    const groups = new Map<string, ObservationView[]>();
    for (const row of latest.rows) {
      if (!FIELDS.includes(row.field as Field)) continue;
      const key = `${row.offering_id}|${row.field}`;
      groups.set(key, [
        ...(groups.get(key) ?? []),
        {
          sourceId: row.source_id,
          value: row.value,
          firstSeenAt: new Date(row.first_seen_at),
          lastConfirmedAt: new Date(row.last_confirmed_at),
          verified: row.kind === 'manual',
        },
      ]);
    }
    const values = [...groups].map(([key, observations]) => {
      const [offeringId, field] = key.split('|') as [string, Field];
      const resolved = resolveValue(field, observations, now);
      return {
        offeringId,
        field,
        value: resolved.value,
        number:
          NUMERIC.includes(field) && resolved.value !== null && USABLE.has(resolved.status)
            ? resolved.value
            : null,
        status: resolved.status,
        lastConfirmedAt: new Date(
          Math.max(...observations.map((o) => o.lastConfirmedAt.getTime())),
        ),
        sources: observations.length,
      };
    });
    for (let j = 0; j < values.length; j += CHUNK) {
      const rows = values.slice(j, j + CHUNK);
      await db
        .insert(registryCurrent)
        .values(rows)
        .onConflictDoUpdate({
          target: [registryCurrent.offeringId, registryCurrent.field],
          set: {
            value: sql`excluded.value`,
            number: sql`excluded.number`,
            status: sql`excluded.status`,
            lastConfirmedAt: sql`excluded.last_confirmed_at`,
            sources: sql`excluded.sources`,
          },
        });
      written += rows.length;
    }
  }
  return written;
}
