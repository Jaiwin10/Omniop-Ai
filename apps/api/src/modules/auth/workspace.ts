import { type Database, workspaceMembers, workspaces } from '@omniop/db';
import { and, eq } from 'drizzle-orm';

type Executor = Pick<Database, 'select' | 'insert'>;

/** Creates a person's private workspace with them as its owner. */
export async function createPersonalWorkspace(db: Executor, userId: string): Promise<string> {
  const [workspace] = await db
    .insert(workspaces)
    .values({ name: 'Personal', kind: 'personal' })
    .returning({ id: workspaces.id });
  if (!workspace) throw new Error('personal workspace was not created');
  await db.insert(workspaceMembers).values({ workspaceId: workspace.id, userId, role: 'owner' });
  return workspace.id;
}

/** The person's private workspace, created if sign-up was interrupted before it existed. */
export async function personalWorkspaceId(db: Database, userId: string): Promise<string> {
  const [membership] = await db
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(
      and(
        eq(workspaceMembers.userId, userId),
        eq(workspaceMembers.role, 'owner'),
        eq(workspaces.kind, 'personal'),
      ),
    )
    .limit(1);
  if (membership) return membership.workspaceId;
  return db.transaction((tx) => createPersonalWorkspace(tx, userId));
}
