import { type ProjectBrief, startingTwin, TwinInputs } from '@omniop/contracts';
import { type Database, projectTwins } from '@omniop/db';
import { and, eq } from 'drizzle-orm';

/** Where a project's stress test starts: agents are assumed only when it connects to something. */
export const startingFor = (brief: ProjectBrief): TwinInputs =>
  startingTwin({ usesTools: brief.integrations.length > 0 });

/** The project's saved stress test, or null when nobody has saved one. */
export async function getTwin(
  db: Database,
  workspaceId: string,
  projectId: string,
  brief: ProjectBrief,
): Promise<TwinInputs | null> {
  const [row] = await db
    .select({ inputs: projectTwins.inputs })
    .from(projectTwins)
    .where(and(eq(projectTwins.workspaceId, workspaceId), eq(projectTwins.projectId, projectId)));
  // Parsed again on the way out: a row is data, and starting values fill fields added later.
  return row ? TwinInputs.parse({ ...startingFor(brief), ...(row.inputs as object) }) : null;
}

export async function saveTwin(
  db: Database,
  workspaceId: string,
  projectId: string,
  userId: string,
  inputs: TwinInputs,
): Promise<void> {
  await db
    .insert(projectTwins)
    .values({ projectId, workspaceId, inputs, updatedBy: userId })
    .onConflictDoUpdate({
      target: projectTwins.projectId,
      set: { inputs, updatedBy: userId, updatedAt: new Date() },
    });
}
