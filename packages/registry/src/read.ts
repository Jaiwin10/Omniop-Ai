import type { DisputeView, OfferingView, RegistryRunView } from '@omniop/contracts';
import {
  type Database,
  registryDisputes,
  registryObservations,
  registryOfferings,
  registryProviders,
  registryRuns,
  registrySources,
} from '@omniop/db';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { ADMIN_SOURCE } from './catalog';
import { refreshCurrent } from './current';
import { normalizeDecimal } from './decimal';
import {
  asDate,
  asModalities,
  asMonthOrDate,
  FIELDS,
  type Field,
  INTEGER_FIELDS,
  PRICE_FIELDS,
} from './fields';
import { type ObservationView, resolveValue } from './resolve';
import { ensureSource } from './store';

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Offerings with every field resolved: value, status, sources and their dates. */
export async function searchOfferings(
  db: Database,
  input: { q?: string; provider?: string; limit: number; cursor?: string; now: Date },
): Promise<{ offerings: OfferingView[]; nextCursor: string | null }> {
  const conditions = [];
  if (input.q) {
    const pattern = `%${escapeLike(input.q)}%`;
    conditions.push(
      sql`(${registryOfferings.modelKey} ilike ${pattern} or ${registryOfferings.displayName} ilike ${pattern})`,
    );
  }
  if (input.provider) conditions.push(eq(registryOfferings.providerId, input.provider));
  if (input.cursor) {
    const [providerId, ...rest] = input.cursor.split('/');
    conditions.push(
      sql`(${registryOfferings.providerId}, ${registryOfferings.modelKey}) > (${providerId ?? ''}, ${rest.join('/')})`,
    );
  }
  const rows = await db
    .select({
      id: registryOfferings.id,
      providerId: registryOfferings.providerId,
      providerName: registryProviders.name,
      modelKey: registryOfferings.modelKey,
      displayName: registryOfferings.displayName,
    })
    .from(registryOfferings)
    .innerJoin(registryProviders, eq(registryProviders.id, registryOfferings.providerId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(asc(registryOfferings.providerId), asc(registryOfferings.modelKey))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > input.limit && last ? `${last.providerId}/${last.modelKey}` : null;
  if (page.length === 0) return { offerings: [], nextCursor };

  const fields = await resolvedFields(
    db,
    page.map((row) => row.id),
    input.now,
  );
  const offerings = page.map((row) => {
    const resolved = fields.get(row.id) ?? {};
    const disputed = Object.values(resolved).some((field) => field.status === 'disputed');
    return { ...row, disputed, fields: resolved };
  });
  return { offerings, nextCursor };
}

/** Every field of the given offerings, resolved from each source's latest observation. */
export async function resolvedFields(
  db: Database,
  ids: readonly string[],
  now: Date,
): Promise<Map<string, OfferingView['fields']>> {
  const out = new Map<string, OfferingView['fields']>();
  if (ids.length === 0) return out;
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
    where o.offering_id = any(${`{${ids.join(',')}}`}::uuid[])
    order by o.offering_id, o.field, o.source_id, o.first_seen_at desc`);
  const byOffering = new Map<string, Map<string, ObservationView[]>>();
  for (const row of latest.rows) {
    const fields = byOffering.get(row.offering_id) ?? new Map<string, ObservationView[]>();
    fields.set(row.field, [
      ...(fields.get(row.field) ?? []),
      {
        sourceId: row.source_id,
        value: row.value,
        firstSeenAt: new Date(row.first_seen_at),
        lastConfirmedAt: new Date(row.last_confirmed_at),
        verified: row.kind === 'manual',
      },
    ]);
    byOffering.set(row.offering_id, fields);
  }
  for (const id of ids) {
    const observed = byOffering.get(id) ?? new Map<string, ObservationView[]>();
    const fields: OfferingView['fields'] = {};
    for (const field of FIELDS) {
      const observations = observed.get(field);
      if (observations) fields[field] = resolveValue(field, observations, now);
    }
    out.set(id, fields);
  }
  return out;
}

const runView = (row: {
  id: string;
  sourceId: string;
  sourceName: string;
  status: 'running' | 'succeeded' | 'failed';
  startedAt: Date;
  finishedAt: Date | null;
  counts: Record<string, number> | null;
  error: string | null;
}): RegistryRunView => ({
  ...row,
  startedAt: row.startedAt.toISOString(),
  finishedAt: row.finishedAt?.toISOString() ?? null,
});

/** The latest run of every source, and the most recent runs overall. */
export async function listRuns(
  db: Database,
): Promise<{ latest: RegistryRunView[]; recent: RegistryRunView[] }> {
  const columns = {
    id: registryRuns.id,
    sourceId: registryRuns.sourceId,
    sourceName: registrySources.name,
    status: registryRuns.status,
    startedAt: registryRuns.startedAt,
    finishedAt: registryRuns.finishedAt,
    counts: registryRuns.counts,
    error: registryRuns.error,
  };
  const recent = await db
    .select(columns)
    .from(registryRuns)
    .innerJoin(registrySources, eq(registrySources.id, registryRuns.sourceId))
    .orderBy(desc(registryRuns.startedAt))
    .limit(30);
  const latest = new Map<string, (typeof recent)[number]>();
  for (const run of recent) if (!latest.has(run.sourceId)) latest.set(run.sourceId, run);
  return { latest: [...latest.values()].map(runView), recent: recent.map(runView) };
}

/** Open disputes, prices first (they change what people pay), then the oldest. */
export async function listOpenDisputes(
  db: Database,
  input: { field?: string; limit: number },
): Promise<{ disputes: DisputeView[]; total: number; byField: Record<string, number> }> {
  const counts = await db
    .select({ field: registryDisputes.field, n: sql<number>`count(*)::int` })
    .from(registryDisputes)
    .where(eq(registryDisputes.status, 'open'))
    .groupBy(registryDisputes.field);
  const byField = Object.fromEntries(counts.map((c) => [c.field, c.n]));
  const prices = sql.join(
    PRICE_FIELDS.map((field) => sql`${field}`),
    sql`, `,
  );
  const rows = await db
    .select({
      id: registryDisputes.id,
      offeringId: registryDisputes.offeringId,
      providerId: registryOfferings.providerId,
      providerName: registryProviders.name,
      modelKey: registryOfferings.modelKey,
      displayName: registryOfferings.displayName,
      field: registryDisputes.field,
      values: registryDisputes.values,
      openedAt: registryDisputes.openedAt,
      updatedAt: registryDisputes.updatedAt,
    })
    .from(registryDisputes)
    .innerJoin(registryOfferings, eq(registryOfferings.id, registryDisputes.offeringId))
    .innerJoin(registryProviders, eq(registryProviders.id, registryOfferings.providerId))
    .where(
      and(
        eq(registryDisputes.status, 'open'),
        input.field ? eq(registryDisputes.field, input.field) : undefined,
      ),
    )
    .orderBy(
      sql`case when ${registryDisputes.field} in (${prices}) then 0 else 1 end`,
      asc(registryDisputes.openedAt),
      asc(registryOfferings.providerId),
    )
    .limit(input.limit);
  const sources = await db
    .select({ id: registrySources.id, name: registrySources.name })
    .from(registrySources);
  const names = new Map(sources.map((s) => [s.id, s.name]));
  return {
    disputes: rows.map((row) => ({
      ...row,
      values: row.values.map((v) => ({ ...v, sourceName: names.get(v.sourceId) ?? v.sourceId })),
      openedAt: row.openedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
    total: Object.values(byField).reduce((sum, n) => sum + n, 0),
    byField,
  };
}

export class InvalidValueError extends Error {
  constructor() {
    super('invalid value for this field');
    this.name = 'InvalidValueError';
  }
}

/** The value an admin typed, in the field's canonical form (or InvalidValueError). */
export function canonicalValue(field: string, value: string): string {
  if (PRICE_FIELDS.includes(field as Field)) {
    try {
      return normalizeDecimal(value);
    } catch {
      throw new InvalidValueError();
    }
  }
  if (INTEGER_FIELDS.includes(field as Field)) {
    if (!/^\d{1,12}$/.test(value)) throw new InvalidValueError();
    return String(Number(value));
  }
  const checked = TEXT_CHECKS[field]?.(value.trim());
  if (checked !== undefined) return checked;
  if (field in TEXT_CHECKS || value.length > 40) throw new InvalidValueError();
  return value;
}

const flag = (value: string) => (value === 'true' || value === 'false' ? value : undefined);
const modalities = (value: string) => asModalities(value.split(','));

/** Stored forms of the text fields; anything else is refused. */
const TEXT_CHECKS: Partial<Record<string, (value: string) => string | undefined>> = {
  release_date: asDate,
  retirement_date: asDate,
  knowledge_cutoff: asMonthOrDate,
  tool_call: flag,
  reasoning: flag,
  open_weights: flag,
  input_modalities: modalities,
  output_modalities: modalities,
};

/**
 * Settles an open dispute with a value an admin checked on an official page. The value is stored
 * as a verified observation with that page as evidence; the dispute keeps its history.
 */
export async function resolveDispute(
  db: Database,
  input: {
    disputeId: string;
    value: string;
    evidenceUrl: string;
    note?: string;
    /** The admin who checked it; null for a check recorded in the repository (verified.ts). */
    userId: string | null;
    now: Date;
  },
): Promise<'resolved' | 'not_found' | 'not_open'> {
  return db.transaction(async (tx) => {
    const [dispute] = await tx
      .select({
        status: registryDisputes.status,
        offeringId: registryDisputes.offeringId,
        field: registryDisputes.field,
      })
      .from(registryDisputes)
      .where(eq(registryDisputes.id, input.disputeId))
      .for('update');
    if (!dispute) return 'not_found';
    if (dispute.status !== 'open') return 'not_open';
    const value = canonicalValue(dispute.field, input.value);
    await ensureSource(tx, ADMIN_SOURCE);
    await tx.insert(registryObservations).values({
      offeringId: dispute.offeringId,
      field: dispute.field,
      sourceId: ADMIN_SOURCE.id,
      value,
      firstSeenAt: input.now,
      lastConfirmedAt: input.now,
      verifiedBy: input.userId,
      evidenceUrl: input.evidenceUrl,
    });
    await tx
      .update(registryDisputes)
      .set({
        status: 'resolved',
        resolvedAt: input.now,
        updatedAt: input.now,
        resolvedBy: input.userId,
        resolutionNote: input.note ?? `Verified at ${input.evidenceUrl}`,
      })
      .where(eq(registryDisputes.id, input.disputeId));
    await refreshCurrent(tx, [dispute.offeringId], input.now);
    return 'resolved';
  });
}
