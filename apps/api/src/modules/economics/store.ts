import { DEFAULT_ECONOMICS, EconomicsInputs } from '@omniop/contracts';
import { type Database, projectEconomics } from '@omniop/db';
import { and, eq } from 'drizzle-orm';

/** The project's saved figures, or null when nobody has entered any. */
export async function getEconomics(
  db: Database,
  workspaceId: string,
  projectId: string,
): Promise<EconomicsInputs | null> {
  const [row] = await db
    .select({ inputs: projectEconomics.inputs })
    .from(projectEconomics)
    .where(
      and(eq(projectEconomics.workspaceId, workspaceId), eq(projectEconomics.projectId, projectId)),
    );
  // Parsed again on the way out: a row is data, and defaults fill fields added later.
  return row ? EconomicsInputs.parse({ ...DEFAULT_ECONOMICS, ...(row.inputs as object) }) : null;
}

export async function saveEconomics(
  db: Database,
  workspaceId: string,
  projectId: string,
  userId: string,
  inputs: EconomicsInputs,
): Promise<void> {
  await db
    .insert(projectEconomics)
    .values({ projectId, workspaceId, inputs, updatedBy: userId })
    .onConflictDoUpdate({
      target: projectEconomics.projectId,
      set: { inputs, updatedBy: userId, updatedAt: new Date() },
    });
}
