import { TaskSet } from '@omniop/contracts';
import { type Database, proofSets } from '@omniop/db';
import { draftExamples } from '@omniop/intelligence';
import { type ModelProvider, ProviderError } from '@omniop/providers';
import type { SpendGuard } from '@omniop/spend';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { GuardRefusal, guardedGenerate } from '../ai/guarded';
import { REFUSALS } from '../ai/refusals';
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
const BUSY = new Set(['rate_limited', 'unavailable', 'timeout']);

/** A project's private examples for ProofLab. */
export function registerSetRoutes(
  app: App,
  deps: {
    db: Database;
    provider: ModelProvider | null;
    guard: SpendGuard;
    model: { provider: string; model: string };
  },
): void {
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

  // Drafts examples from the project's brief with Omniop's own AI, spend-guarded. Nothing is
  // saved: the person reads and corrects the draft, then saves it like examples they typed.
  app.post(
    '/v1/projects/:id/prooflab/set/draft',
    {
      preHandler: [requireSameOrigin, requireViewer],
      config: { rateLimit: { max: 10, timeWindow: 60_000 } },
      schema: { params: Id },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const project = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
      if (!deps.provider) {
        return reply
          .code(503)
          .send(errorBody('ai_unavailable', 'AI is not available right now.', request.id));
      }
      try {
        const result = await draftExamples(
          guardedGenerate({
            guard: deps.guard,
            provider: deps.provider,
            model: deps.model,
            userId: viewer.userId,
            workspaceId: viewer.workspaceId,
            workflow: 'drafting',
          }),
          project.brief,
          deps.model.model,
        );
        if (!result.ok) {
          return reply
            .code(422)
            .send(
              errorBody(
                'not_drafted',
                "Omniop couldn't draft examples for this project. Write a few of your own instead.",
                request.id,
              ),
            );
        }
        return { taskSet: result.taskSet };
      } catch (error) {
        if (error instanceof GuardRefusal) {
          const refusal = REFUSALS[error.reason];
          return reply
            .code(refusal.status)
            .send(errorBody(refusal.code, refusal.message, request.id));
        }
        if (error instanceof ProviderError) {
          request.log.warn({ kind: error.kind }, 'prooflab draft failed');
          return BUSY.has(error.kind)
            ? reply
                .code(503)
                .send(
                  errorBody(
                    'provider_busy',
                    'The AI provider is busy. Please try again shortly.',
                    request.id,
                  ),
                )
            : reply
                .code(502)
                .send(errorBody('provider_failed', 'The draft could not be finished.', request.id));
        }
        throw error;
      }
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
