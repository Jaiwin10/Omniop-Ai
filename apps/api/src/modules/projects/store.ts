import {
  type PreferredModel as Preferred,
  PreferredModel,
  type ProjectBrief,
} from '@omniop/contracts';
import { type Database, projectBriefs, projects } from '@omniop/db';
import { and, desc, eq, sql } from 'drizzle-orm';

// Every function takes the workspace from the caller's session and never reads across
// workspaces; a composite foreign key ties each brief to its project's workspace.

export type BriefSource = 'extracted' | 'answered' | 'edited';
export type ProjectRecord = {
  id: string;
  title: string;
  description: string;
  conversationId: string | null;
  status: 'draft' | 'confirmed';
  createdAt: Date;
  updatedAt: Date;
  version: number;
  source: BriefSource;
  brief: ProjectBrief;
  /** The model chosen in ProofLab for the plan, or null. */
  preferredModel: Preferred | null;
};

/** A stored choice that no longer reads as one is treated as none. */
const preferredOf = (value: unknown): Preferred | null => {
  const parsed = PreferredModel.safeParse(value);
  return parsed.success ? parsed.data : null;
};

/** Records (or clears, with null) the model chosen in ProofLab; false if not in this workspace. */
export async function setPreferredModel(
  db: Database,
  workspaceId: string,
  projectId: string,
  preferred: Preferred | null,
): Promise<boolean> {
  const rows = await db
    .update(projects)
    .set({ preferredModel: preferred, updatedAt: new Date() })
    .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)))
    .returning({ id: projects.id });
  return rows.length > 0;
}

export async function createProject(
  db: Database,
  workspaceId: string,
  userId: string,
  input: { title: string; description: string; brief: ProjectBrief; conversationId?: string },
): Promise<ProjectRecord> {
  return db.transaction(async (tx) => {
    const [project] = await tx
      .insert(projects)
      .values({
        workspaceId,
        userId,
        title: input.title,
        description: input.description,
        conversationId: input.conversationId ?? null,
      })
      .returning();
    if (!project) throw new Error('project not created');
    await tx.insert(projectBriefs).values({
      projectId: project.id,
      workspaceId,
      version: 1,
      brief: input.brief,
      source: 'extracted',
      createdBy: userId,
    });
    return {
      ...project,
      version: 1,
      source: 'extracted',
      brief: input.brief,
      preferredModel: preferredOf(project.preferredModel),
    };
  });
}

export async function listProjects(
  db: Database,
  workspaceId: string,
): Promise<{ id: string; title: string; status: 'draft' | 'confirmed'; updatedAt: Date }[]> {
  return db
    .select({
      id: projects.id,
      title: projects.title,
      status: projects.status,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .orderBy(desc(projects.createdAt), desc(projects.id));
}

export async function getProject(
  db: Database,
  workspaceId: string,
  id: string,
): Promise<ProjectRecord | null> {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.workspaceId, workspaceId)));
  if (!project) return null;
  const [latest] = await db
    .select()
    .from(projectBriefs)
    .where(and(eq(projectBriefs.projectId, id), eq(projectBriefs.workspaceId, workspaceId)))
    .orderBy(desc(projectBriefs.version))
    .limit(1);
  if (!latest) return null;
  return {
    ...project,
    preferredModel: preferredOf(project.preferredModel),
    version: latest.version,
    source: latest.source,
    brief: latest.brief as ProjectBrief,
  };
}

/** Saves the next version (numbered in the same transaction); null if not in this workspace. */
export async function addBriefVersion(
  db: Database,
  workspaceId: string,
  projectId: string,
  userId: string,
  brief: ProjectBrief,
  source: BriefSource,
): Promise<number | null> {
  return db.transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)))
      .for('update');
    if (!project) return null;
    const [last] = await tx
      .select({ version: sql<number>`max(${projectBriefs.version})::int` })
      .from(projectBriefs)
      .where(eq(projectBriefs.projectId, projectId));
    const version = (last?.version ?? 0) + 1;
    await tx
      .insert(projectBriefs)
      .values({ projectId, workspaceId, version, brief, source, createdBy: userId });
    await tx.update(projects).set({ updatedAt: sql`now()` }).where(eq(projects.id, projectId));
    return version;
  });
}

export async function setStatus(
  db: Database,
  workspaceId: string,
  id: string,
  status: 'draft' | 'confirmed',
): Promise<boolean> {
  const updated = await db
    .update(projects)
    .set({ status, updatedAt: sql`now()` })
    .where(and(eq(projects.id, id), eq(projects.workspaceId, workspaceId)))
    .returning({ id: projects.id });
  return updated.length > 0;
}

export async function deleteProject(
  db: Database,
  workspaceId: string,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .delete(projects)
    .where(and(eq(projects.id, id), eq(projects.workspaceId, workspaceId)))
    .returning({ id: projects.id });
  return deleted.length > 0;
}
