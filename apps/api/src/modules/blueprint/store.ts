import type { Assumption, Blueprint, BlueprintOption } from '@omniop/contracts';
import {
  architectureEdges,
  architectureNodes,
  architectures,
  type Database,
  projects,
} from '@omniop/db';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

export type StoredGeneration = {
  generation: number;
  briefVersion: number;
  createdAt: Date;
  assumptions: Assumption[];
  options: (BlueprintOption & { id: string })[];
};

/** Saves every option of a blueprint as the project's next generation; null if not in this workspace. */
export async function saveGeneration(
  db: Database,
  workspaceId: string,
  projectId: string,
  userId: string,
  briefVersion: number,
  blueprint: Blueprint,
): Promise<number | null> {
  return db.transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)))
      .for('update');
    if (!project) return null;
    const [last] = await tx
      .select({ n: sql<number>`coalesce(max(${architectures.generation}), 0)::int` })
      .from(architectures)
      .where(eq(architectures.projectId, projectId));
    const generation = (last?.n ?? 0) + 1;
    for (const [position, { graph, ...option }] of blueprint.options.entries()) {
      const [row] = await tx
        .insert(architectures)
        .values({
          workspaceId,
          projectId,
          briefVersion,
          generation,
          position,
          option,
          assumptions: blueprint.assumptions,
          createdBy: userId,
        })
        .returning({ id: architectures.id });
      if (!row) throw new Error('architecture not saved');
      await tx.insert(architectureNodes).values(
        graph.nodes.map((n) => ({
          architectureId: row.id,
          workspaceId,
          key: n.key,
          kind: n.kind,
          label: n.label,
          monthlyUsd: n.monthlyUsd,
        })),
      );
      if (graph.edges.length) {
        await tx.insert(architectureEdges).values(
          graph.edges.map((e) => ({
            architectureId: row.id,
            workspaceId,
            fromKey: e.from,
            toKey: e.to,
            kind: e.kind,
          })),
        );
      }
    }
    return generation;
  });
}

/** The project's latest generation with each option's graph, or null. */
export async function latestGeneration(
  db: Database,
  workspaceId: string,
  projectId: string,
): Promise<StoredGeneration | null> {
  const rows = await db
    .select()
    .from(architectures)
    .where(and(eq(architectures.projectId, projectId), eq(architectures.workspaceId, workspaceId)))
    .orderBy(desc(architectures.generation), asc(architectures.position));
  const latest = rows.filter((r) => r.generation === rows[0]?.generation);
  const first = latest[0];
  if (!first) return null;
  const options = [];
  for (const row of latest) {
    const nodes = await db
      .select()
      .from(architectureNodes)
      .where(eq(architectureNodes.architectureId, row.id));
    const edges = await db
      .select()
      .from(architectureEdges)
      .where(eq(architectureEdges.architectureId, row.id));
    options.push({
      ...(row.option as Omit<BlueprintOption, 'graph'>),
      id: row.id,
      graph: {
        nodes: nodes.map((n) => ({
          key: n.key,
          kind: n.kind,
          label: n.label,
          monthlyUsd: n.monthlyUsd === null ? null : Number(n.monthlyUsd).toFixed(9),
        })),
        edges: edges.map((e) => ({ from: e.fromKey, to: e.toKey, kind: e.kind })),
      },
    });
  }
  return {
    generation: first.generation,
    briefVersion: first.briefVersion,
    createdAt: first.createdAt,
    assumptions: first.assumptions as Assumption[],
    options,
  };
}

/** Keys of the nodes that point at `key` in one architecture ("what depends on this?"). */
export async function dependents(
  db: Database,
  workspaceId: string,
  architectureId: string,
  key: string,
): Promise<string[]> {
  const rows = await db
    .select({ from: architectureEdges.fromKey })
    .from(architectureEdges)
    .where(
      and(
        eq(architectureEdges.architectureId, architectureId),
        eq(architectureEdges.workspaceId, workspaceId),
        eq(architectureEdges.toKey, key),
      ),
    );
  return rows.map((r) => r.from);
}

/** The component with the highest monthly estimate in one architecture. */
export async function costliest(
  db: Database,
  workspaceId: string,
  architectureId: string,
): Promise<{ key: string; label: string; monthlyUsd: string } | null> {
  const [row] = await db
    .select({
      key: architectureNodes.key,
      label: architectureNodes.label,
      usd: architectureNodes.monthlyUsd,
    })
    .from(architectureNodes)
    .where(
      and(
        eq(architectureNodes.architectureId, architectureId),
        eq(architectureNodes.workspaceId, workspaceId),
        eq(architectureNodes.kind, 'component'),
        sql`${architectureNodes.monthlyUsd} is not null`,
      ),
    )
    .orderBy(desc(architectureNodes.monthlyUsd))
    .limit(1);
  return row?.usd ? { key: row.key, label: row.label, monthlyUsd: row.usd } : null;
}
