import type { MeResponse } from '@omniop/contracts';
import { type Database, users, workspaces } from '@omniop/db';
import { eq } from 'drizzle-orm';
import type { Viewer } from '../auth/viewer';
import { getPrivacy } from './privacy';

export async function getMe(db: Database, viewer: Viewer): Promise<MeResponse> {
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, viewer.userId))
    .limit(1);
  const [workspace] = await db
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, viewer.workspaceId))
    .limit(1);
  if (!user || !workspace) throw new Error('signed-in person has no account or workspace');
  return {
    user,
    workspace,
    isAdmin: viewer.isAdmin,
    privacy: await getPrivacy(db, viewer.userId),
  };
}
