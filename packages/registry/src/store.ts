import {
  type Database,
  registryDisputes,
  registryObservations,
  registryOfferings,
  registryProviders,
  registryRuns,
  registrySources,
} from '@omniop/db';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { SourceInfo } from './catalog';
import { refreshCurrent } from './current';
import { diffObservations, type IncomingValue, valueKey } from './diff';
import { type SourceValue, valuesDisagree } from './disputes';
import type { Field, SourceRecord } from './fields';

const CHUNK = 1000;
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

export type RunSummary = {
  runId: string;
  offerings: number;
  inserted: number;
  confirmed: number;
  skipped: number;
  ignored: number;
  disputesOpened: number;
  disputesClosed: number;
};

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

export async function ensureSource(db: Database | Tx, source: SourceInfo): Promise<void> {
  const { id, name, url, licence, kind } = source;
  await db
    .insert(registrySources)
    .values({ id, name, url, licence, kind })
    .onConflictDoUpdate({ target: registrySources.id, set: { name, url, licence, kind } });
}

/** Records a run that failed before it could be applied (e.g. the source could not be fetched). */
export async function recordFailedRun(
  db: Database,
  input: { source: SourceInfo; error: string; now: Date },
): Promise<string> {
  await ensureSource(db, input.source);
  const [run] = await db
    .insert(registryRuns)
    .values({
      sourceId: input.source.id,
      startedAt: input.now,
      finishedAt: input.now,
      status: 'failed',
      error: input.error.slice(0, 500),
    })
    .returning({ id: registryRuns.id });
  return run?.id ?? '';
}

/**
 * Applies one source's data: offerings are upserted, a value is inserted only when it changed
 * (otherwise its last-confirmed date moves), and disputes open, update or close. The run is
 * recorded first so a failure stays visible; the data changes happen in one transaction.
 */
export async function applyRun(
  db: Database,
  input: {
    source: SourceInfo;
    records: readonly SourceRecord[];
    skipped: number;
    ignored: number;
    contentSha256: string;
    now: Date;
  },
): Promise<RunSummary> {
  const { source, records, now } = input;
  await ensureSource(db, source);
  const [run] = await db
    .insert(registryRuns)
    .values({ sourceId: source.id, startedAt: now, contentSha256: input.contentSha256 })
    .returning({ id: registryRuns.id });
  const runId = run?.id ?? '';
  try {
    const counts = await db.transaction(async (tx) => {
      const offeringIds = await upsertOfferings(tx, records);
      const incoming: IncomingValue[] = records.flatMap((record) => {
        const offeringId = offeringIds.get(`${record.providerId}/${record.modelKey}`) ?? '';
        return Object.entries(record.values).map(([field, value]) => ({
          offeringKey: offeringId,
          field: field as Field,
          value: value as string,
        }));
      });
      const current = await currentValuesFor(tx, source.id);
      const { inserts, confirms } = diffObservations(current, incoming);
      for (const batch of chunks(inserts)) {
        await tx.insert(registryObservations).values(
          batch.map((item) => ({
            offeringId: item.offeringKey,
            field: item.field,
            sourceId: source.id,
            value: item.value,
            runId,
            firstSeenAt: now,
            lastConfirmedAt: now,
          })),
        );
      }
      for (const batch of chunks(confirms)) {
        await tx
          .update(registryObservations)
          .set({ lastConfirmedAt: now })
          .where(inArray(registryObservations.id, batch));
      }
      const touched = [...new Set(offeringIds.values())];
      const disputes = await refreshDisputes(tx, touched, now);
      await refreshCurrent(tx, touched, now);
      return {
        offerings: offeringIds.size,
        inserted: inserts.length,
        confirmed: confirms.length,
        skipped: input.skipped,
        ignored: input.ignored,
        disputesOpened: disputes.opened,
        disputesClosed: disputes.closed,
      };
    });
    await db
      .update(registryRuns)
      .set({ status: 'succeeded', finishedAt: new Date(), counts })
      .where(eq(registryRuns.id, runId));
    return { runId, ...counts };
  } catch (error) {
    await db
      .update(registryRuns)
      .set({
        status: 'failed',
        finishedAt: new Date(),
        error: (error instanceof Error ? error.message : 'unknown error').slice(0, 500),
      })
      .where(eq(registryRuns.id, runId));
    throw error;
  }
}

async function upsertOfferings(tx: Tx, records: readonly SourceRecord[]) {
  const providers = new Map<string, { name?: string; docsUrl?: string }>();
  for (const record of records) {
    const known = providers.get(record.providerId);
    if (!known?.name) {
      providers.set(record.providerId, {
        ...(record.providerName ? { name: record.providerName } : {}),
        ...(record.providerDocsUrl ? { docsUrl: record.providerDocsUrl } : {}),
      });
    }
  }
  for (const [id, provider] of providers) {
    // A source that names providers (models.dev) sets the name; others never overwrite it.
    const row = { id, name: provider.name ?? id, docsUrl: provider.docsUrl ?? null };
    if (provider.name) {
      await tx
        .insert(registryProviders)
        .values(row)
        .onConflictDoUpdate({
          target: registryProviders.id,
          set: {
            name: row.name,
            docsUrl: sql`coalesce(${row.docsUrl}, ${registryProviders.docsUrl})`,
          },
        });
    } else {
      await tx.insert(registryProviders).values(row).onConflictDoNothing();
    }
  }
  const named = records.filter((record) => record.modelName);
  const unnamed = records.filter((record) => !record.modelName);
  for (const batch of chunks(named)) {
    await tx
      .insert(registryOfferings)
      .values(
        batch.map((r) => ({
          providerId: r.providerId,
          modelKey: r.modelKey,
          displayName: r.modelName ?? r.modelKey,
        })),
      )
      .onConflictDoUpdate({
        target: [registryOfferings.providerId, registryOfferings.modelKey],
        set: { displayName: sql`excluded.display_name` },
      });
  }
  for (const batch of chunks(unnamed)) {
    await tx
      .insert(registryOfferings)
      .values(
        batch.map((r) => ({
          providerId: r.providerId,
          modelKey: r.modelKey,
          displayName: r.modelKey,
        })),
      )
      .onConflictDoNothing();
  }
  const ids = new Map<string, string>();
  for (const batch of chunks([...providers.keys()])) {
    const rows = await tx
      .select({
        id: registryOfferings.id,
        providerId: registryOfferings.providerId,
        modelKey: registryOfferings.modelKey,
      })
      .from(registryOfferings)
      .where(inArray(registryOfferings.providerId, batch));
    for (const row of rows) ids.set(`${row.providerId}/${row.modelKey}`, row.id);
  }
  // Only the offerings this run mentions.
  return new Map(
    records.map((r) => [
      `${r.providerId}/${r.modelKey}`,
      ids.get(`${r.providerId}/${r.modelKey}`) ?? '',
    ]),
  );
}

async function currentValuesFor(tx: Tx, sourceId: string) {
  const result = await tx.execute<{
    id: string;
    offering_id: string;
    field: string;
    value: string;
  }>(sql`
    select distinct on (offering_id, field) id, offering_id, field, value
    from registry_observations where source_id = ${sourceId}
    order by offering_id, field, first_seen_at desc`);
  return new Map(
    result.rows.map((row) => [
      valueKey(row.offering_id, row.field),
      { id: row.id, value: row.value },
    ]),
  );
}

type Latest = {
  offering_id: string;
  field: string;
  source_id: string;
  value: string;
  first_seen_at: Date;
  kind: 'catalog' | 'manual';
};

/** Whether a field needs review: sources disagree, unless an admin settled it since. */
function needsReview(field: Field, latest: readonly Latest[]): SourceValue[] | null {
  const catalog = latest.filter((o) => o.kind === 'catalog');
  const verified = latest
    .filter((o) => o.kind === 'manual')
    .sort((a, b) => b.first_seen_at.getTime() - a.first_seen_at.getTime())[0];
  if (verified) {
    const changed = catalog.filter((o) => o.first_seen_at > verified.first_seen_at);
    const values = [
      { sourceId: verified.source_id, value: verified.value },
      ...changed.map((o) => ({ sourceId: o.source_id, value: o.value })),
    ];
    return valuesDisagree(field, values) ? values : null;
  }
  const values = catalog.map((o) => ({ sourceId: o.source_id, value: o.value }));
  return valuesDisagree(field, values) ? values : null;
}

async function refreshDisputes(tx: Tx, offeringIds: readonly string[], now: Date) {
  let opened = 0;
  let closed = 0;
  for (const batch of chunks(offeringIds)) {
    const result = await tx.execute<Latest>(sql`
      select distinct on (o.offering_id, o.field, o.source_id)
        o.offering_id, o.field, o.source_id, o.value, o.first_seen_at, s.kind
      from registry_observations o join registry_sources s on s.id = o.source_id
      where o.offering_id in (
        select offering_id from registry_observations
        where offering_id = any(${`{${batch.join(',')}}`}::uuid[])
        group by offering_id having count(distinct source_id) > 1)
      order by o.offering_id, o.field, o.source_id, o.first_seen_at desc`);
    const groups = new Map<string, Latest[]>();
    for (const row of result.rows) {
      const key = valueKey(row.offering_id, row.field);
      groups.set(key, [
        ...(groups.get(key) ?? []),
        { ...row, first_seen_at: new Date(row.first_seen_at) },
      ]);
    }
    const open = await tx
      .select({
        id: registryDisputes.id,
        offeringId: registryDisputes.offeringId,
        field: registryDisputes.field,
      })
      .from(registryDisputes)
      .where(and(eq(registryDisputes.status, 'open'), inArray(registryDisputes.offeringId, batch)));
    const openByKey = new Map(open.map((d) => [valueKey(d.offeringId, d.field), d.id]));

    for (const [key, latest] of groups) {
      const [offeringId, field] = key.split('|') as [string, Field];
      const values = needsReview(field, latest);
      const openId = openByKey.get(key);
      if (values && openId) {
        await tx
          .update(registryDisputes)
          .set({ values, updatedAt: now })
          .where(eq(registryDisputes.id, openId));
      } else if (values) {
        await tx
          .insert(registryDisputes)
          .values({ offeringId, field, values, openedAt: now, updatedAt: now });
        opened += 1;
      } else if (openId) {
        await tx
          .update(registryDisputes)
          .set({
            status: 'resolved',
            resolvedAt: now,
            updatedAt: now,
            resolutionNote: 'Sources now agree.',
          })
          .where(eq(registryDisputes.id, openId));
        closed += 1;
      }
    }
  }
  return { opened, closed };
}
