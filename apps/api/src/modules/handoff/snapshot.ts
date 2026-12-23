import { MONTHS, partsOf, stressTest } from '@omniop/chronotwin';
import type { HandoffSnapshot } from '@omniop/contracts';
import { type Database, proofRuns, users } from '@omniop/db';
import { decompose } from '@omniop/intelligence';
import { ADMIN_SOURCE, CATALOG_SOURCES, evidenceFor } from '@omniop/registry';
import { watchFor } from '@omniop/watch';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { latestGeneration } from '../blueprint/store';
import { getEconomics } from '../economics/store';
import type { getProject } from '../projects/store';
import { viewRun } from '../prooflab/runner';
import { currentRates } from '../rates/routes';
import { getTwin } from '../twin/store';

type Project = NonNullable<Awaited<ReturnType<typeof getProject>>>;

/** Catalog facts carried into the handoff for each chosen model. */
const EVIDENCE_FIELDS = [
  'input_price',
  'output_price',
  'cache_read_price',
  'context_window',
  'release_date',
];
const SOURCE_NAMES = new Map([...CATALOG_SOURCES, ADMIN_SOURCE].map((s) => [s.id, s.name]));
const ASSUMED_USES = 20;

/**
 * Freezes everything a handoff is generated from. Only facts Omniop holds go in: the brief,
 * the approved option, catalog evidence, the person's figures, measured runs, the watch state.
 * Keys never do (they are not read here). Null when the option is not in the latest design.
 */
export async function assembleSnapshot(
  db: Database,
  input: {
    workspaceId: string;
    userId: string;
    project: Project;
    architectureId: string;
    version: number;
    now: Date;
  },
): Promise<HandoffSnapshot | null> {
  const { workspaceId, project, now } = input;
  const design = await latestGeneration(db, workspaceId, project.id);
  const option = design?.options.find((o) => o.id === input.architectureId);
  if (!design || !option) return null;
  const { id: _id, ...approved } = option;

  const models = option.choices.flatMap((c) => (c.model ? [c.model] : []));
  const unique = [...new Map(models.map((m) => [m.offeringId, m])).values()];
  const fields = await evidenceFor(
    db,
    unique.map((m) => m.offeringId),
    now,
  );
  const evidence = unique.map((m) => {
    const resolved = fields.get(m.offeringId) ?? {};
    return {
      providerId: m.providerId,
      modelKey: m.modelKey,
      displayName: m.displayName,
      fields: Object.fromEntries(
        EVIDENCE_FIELDS.flatMap((f) => {
          const r = resolved[f];
          if (!r) return [];
          return [
            [
              f,
              {
                value: r.value,
                status: r.status,
                sources: r.sources.map((s) => ({
                  sourceName: SOURCE_NAMES.get(s.sourceId) ?? s.sourceId,
                  value: s.value,
                  lastConfirmedAt: new Date(s.lastConfirmedAt).toISOString(),
                })),
              },
            ],
          ];
        }),
      ),
    };
  });

  const figures = await getEconomics(db, workspaceId, project.id);
  const twin = await getTwin(db, workspaceId, project.id, project.brief);
  const usesPerPerson = project.brief.requestsPerUserPerMonth?.value ?? ASSUMED_USES;
  const stressed = twin
    ? stressTest({ parts: partsOf(approved), inputs: twin, usesPerPerson })
    : null;
  const [latestRun] = await db
    .select({ id: proofRuns.id })
    .from(proofRuns)
    .where(
      and(
        eq(proofRuns.workspaceId, workspaceId),
        eq(proofRuns.projectId, project.id),
        isNotNull(proofRuns.finishedAt),
      ),
    )
    .orderBy(desc(proofRuns.createdAt))
    .limit(1);
  const run = latestRun ? await viewRun(db, workspaceId, project.id, latestRun.id) : null;
  const watch = await watchFor(db, workspaceId, project.id);
  const [approver] = await db
    .select({ name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, input.userId));

  return {
    version: input.version,
    approvedAt: now.toISOString(),
    approvedBy: approver?.name || approver?.email || 'A workspace member',
    project: {
      id: project.id,
      title: project.title,
      description: project.description,
      briefVersion: project.version,
    },
    brief: project.brief,
    components: decompose(project.brief),
    design: { generation: design.generation, option: approved, assumptions: design.assumptions },
    evidence,
    economics: figures
      ? {
          inputs: figures,
          usesPerPerson,
          saved: true,
          rates: (figures.currency ?? 'USD') === 'USD' ? null : await currentRates(db),
        }
      : null,
    proof: run ? { finishedAt: run.finishedAt, cases: run.cases, summary: run.summary } : null,
    stress:
      twin && stressed
        ? {
            inputs: twin,
            months: MONTHS,
            normalUsd: stressed.normalUsd,
            badUsd: stressed.badUsd,
            veryBadUsd: stressed.veryBadUsd,
          }
        : null,
    watch: watch
      ? {
          optionTitle: watch.option.title,
          openAlerts: watch.alerts.filter((a) => a.resolvedAt === null).length,
          checkedAt: watch.checkedAt?.toISOString() ?? null,
        }
      : null,
  };
}
