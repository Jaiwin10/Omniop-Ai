import { Change, BlueprintOption as FullOption, type ModelFacts } from '@omniop/contracts';
import { architectures, type Database, watchAlerts, watches } from '@omniop/db';
import { factsFor } from '@omniop/registry';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { detectChanges } from './detect';

/** An option as stored: its graph lives in the node and edge tables, not in this record. */
const BlueprintOption = FullOption.omit({ graph: true });
type BlueprintOption = ReturnType<typeof BlueprintOption.parse>;

export type StoredWatch = {
  id: string;
  architectureId: string;
  option: BlueprintOption;
  baseline: ModelFacts[];
  watchedAt: Date;
  checkedAt: Date | null;
  alerts: { id: string; change: Change; createdAt: Date; resolvedAt: Date | null }[];
};

const offeringsOf = (option: BlueprintOption) => [
  ...new Set(option.choices.flatMap((c) => (c.model ? [c.model.offeringId] : []))),
];

/** Facts for every model of the option; a model missing from the catalog is recorded as absent. */
async function snapshot(db: Database, option: BlueprintOption): Promise<ModelFacts[]> {
  const facts = await factsFor(db, offeringsOf(option));
  return option.choices
    .flatMap((c) => {
      if (!c.model) return [];
      return [
        facts.get(c.model.offeringId) ?? {
          offeringId: c.model.offeringId,
          providerId: c.model.providerId,
          modelKey: c.model.modelKey,
          displayName: c.model.displayName,
          present: false,
          inputPerM: null,
          outputPerM: null,
          retirementDate: null,
          deprecated: false,
        },
      ];
    })
    .filter((f, i, all) => all.findIndex((g) => g.offeringId === f.offeringId) === i);
}

/** Watches one option of a project (replacing any earlier watch and its alerts). */
export async function startWatch(
  db: Database,
  workspaceId: string,
  projectId: string,
  architectureId: string,
  userId: string,
  now: Date,
): Promise<string | null> {
  const [row] = await db
    .select({ option: architectures.option })
    .from(architectures)
    .where(
      and(
        eq(architectures.id, architectureId),
        eq(architectures.workspaceId, workspaceId),
        eq(architectures.projectId, projectId),
      ),
    );
  if (!row) return null;
  const baseline = await snapshot(db, BlueprintOption.parse(row.option));
  return db.transaction(async (tx) => {
    const [watch] = await tx
      .insert(watches)
      .values({
        workspaceId,
        projectId,
        architectureId,
        baseline,
        createdBy: userId,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: watches.projectId,
        set: { architectureId, baseline, createdBy: userId, createdAt: now, checkedAt: null },
      })
      .returning({ id: watches.id });
    if (!watch) throw new Error('watch not saved');
    await tx.delete(watchAlerts).where(eq(watchAlerts.watchId, watch.id));
    return watch.id;
  });
}

export async function watchFor(
  db: Database,
  workspaceId: string,
  projectId: string,
): Promise<StoredWatch | null> {
  const [row] = await db
    .select({
      id: watches.id,
      architectureId: watches.architectureId,
      baseline: watches.baseline,
      createdAt: watches.createdAt,
      checkedAt: watches.checkedAt,
      option: architectures.option,
    })
    .from(watches)
    .innerJoin(architectures, eq(architectures.id, watches.architectureId))
    .where(and(eq(watches.workspaceId, workspaceId), eq(watches.projectId, projectId)));
  if (!row) return null;
  const alerts = await db
    .select()
    .from(watchAlerts)
    .where(and(eq(watchAlerts.watchId, row.id), eq(watchAlerts.workspaceId, workspaceId)))
    .orderBy(asc(watchAlerts.createdAt), asc(watchAlerts.key));
  return {
    id: row.id,
    architectureId: row.architectureId,
    option: BlueprintOption.parse(row.option),
    baseline: row.baseline as ModelFacts[],
    watchedAt: row.createdAt,
    checkedAt: row.checkedAt,
    alerts: alerts.map((a) => ({
      id: a.id,
      change: Change.parse(a.change),
      createdAt: a.createdAt,
      resolvedAt: a.resolvedAt,
    })),
  };
}

/**
 * Re-checks watched options against the catalog: raises each new change once and resolves
 * open alerts whose change is gone. Reads facts only for the models those options use.
 */
export async function checkWatches(
  db: Database,
  now: Date,
  only?: { workspaceId: string; projectId: string },
): Promise<{ checked: number; raised: number; resolved: number }> {
  const rows = await db
    .select({ id: watches.id, workspaceId: watches.workspaceId, baseline: watches.baseline })
    .from(watches)
    .where(
      only
        ? and(eq(watches.workspaceId, only.workspaceId), eq(watches.projectId, only.projectId))
        : undefined,
    );
  const ids = [
    ...new Set(rows.flatMap((r) => (r.baseline as ModelFacts[]).map((f) => f.offeringId))),
  ];
  const current = await factsFor(db, ids);
  let raised = 0;
  let resolved = 0;
  for (const row of rows) {
    const changes = detectChanges(row.baseline as ModelFacts[], current, now);
    const keys = new Set(changes.map((c) => c.key));
    await db.transaction(async (tx) => {
      if (changes.length > 0) {
        const added = await tx
          .insert(watchAlerts)
          .values(
            changes.map((change) => ({
              watchId: row.id,
              workspaceId: row.workspaceId,
              key: change.key,
              change,
              createdAt: now,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: watchAlerts.id });
        raised += added.length;
      }
      const open = await tx
        .select({ id: watchAlerts.id, key: watchAlerts.key })
        .from(watchAlerts)
        .where(and(eq(watchAlerts.watchId, row.id), isNull(watchAlerts.resolvedAt)));
      const gone = open.filter((a) => !keys.has(a.key)).map((a) => a.id);
      if (gone.length > 0) {
        await tx.update(watchAlerts).set({ resolvedAt: now }).where(inArray(watchAlerts.id, gone));
        resolved += gone.length;
      }
      await tx.update(watches).set({ checkedAt: now }).where(eq(watches.id, row.id));
    });
  }
  return { checked: rows.length, raised, resolved };
}

/** Keeps the option as it is now: today's facts become the baseline and open alerts close. */
export async function keepWatch(
  db: Database,
  workspaceId: string,
  projectId: string,
  now: Date,
): Promise<boolean> {
  const watch = await watchFor(db, workspaceId, projectId);
  if (!watch) return false;
  const baseline = await snapshot(db, watch.option);
  await db.transaction(async (tx) => {
    await tx.update(watches).set({ baseline, checkedAt: now }).where(eq(watches.id, watch.id));
    await tx
      .update(watchAlerts)
      .set({ resolvedAt: now })
      .where(and(eq(watchAlerts.watchId, watch.id), isNull(watchAlerts.resolvedAt)));
  });
  return true;
}

export async function stopWatch(
  db: Database,
  workspaceId: string,
  projectId: string,
): Promise<void> {
  await db
    .delete(watches)
    .where(and(eq(watches.workspaceId, workspaceId), eq(watches.projectId, projectId)));
}
