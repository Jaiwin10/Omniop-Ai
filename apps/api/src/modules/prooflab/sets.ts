import { TaskSet } from '@omniop/contracts';
import { type Database, proofSets } from '@omniop/db';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { getProject } from '../projects/store';

export async function getTaskSet(db: Database, workspaceId: string, projectId: string) {
  const [row] = await db
    .select({ taskSet: proofSets.taskSet })
    .from(proofSets)
    .where(and(eq(proofSets.workspaceId, workspaceId), eq(proofSets.projectId, projectId)));
  return row ? TaskSet.parse(row.taskSet) : null;
}

const Id = z.object({ id: z.uuid() });

/** A project's private examples for ProofLab. */
export function registerSetRoutes(app: App, deps: { db: Database }): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.get(
    '/v1/projects/:id/prooflab/set',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      return { taskSet: await getTaskSet(deps.db, workspaceId, project.id) };
    },
  );

  app.put(
    '/v1/projects/:id/prooflab/set',
    { preHandler: [requireSameOrigin, requireViewer], schema: { params: Id, body: TaskSet } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      const ids = new Set(request.body.cases.map((c) => c.id));
      if (ids.size !== request.body.cases.length) {
        return reply
          .code(400)
          .send(errorBody('duplicate_case', 'Each example needs its own name.', request.id));
      }
      await deps.db
        .insert(proofSets)
        .values({
          projectId: project.id,
          workspaceId: viewer.workspaceId,
          taskSet: request.body,
          updatedBy: viewer.userId,
        })
        .onConflictDoUpdate({
          target: proofSets.projectId,
          set: { taskSet: request.body, updatedBy: viewer.userId, updatedAt: new Date() },
        });
      return { taskSet: request.body };
    },
  );
}
