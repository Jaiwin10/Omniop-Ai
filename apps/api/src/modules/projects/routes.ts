import {
  AnswersRequest,
  CreateProjectRequest,
  ProjectList,
  type ProjectView,
  UpdateBriefRequest,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import {
  applyAnswers,
  decompose,
  extractBrief,
  markEdits,
  questionsFor,
} from '@omniop/intelligence';
import { type ModelProvider, ProviderError } from '@omniop/providers';
import type { SpendGuard } from '@omniop/spend';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { GuardRefusal, guardedGenerate } from '../ai/guarded';
import { REFUSALS } from '../ai/refusals';
import { viewerOf } from '../auth/viewer';
import { appendMessage, createConversation } from '../chat/store';
import type { Quotas } from '../plans/quotas';
import {
  addBriefVersion,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  type ProjectRecord,
  setStatus,
} from './store';

const Id = z.object({ id: z.uuid() });
const BUSY = new Set(['rate_limited', 'unavailable', 'timeout']);

const titleOf = (description: string) => {
  const line = description.split('\n').find((l) => l.trim()) ?? description;
  const words = line.replace(/\s+/g, ' ').trim();
  return words.length > 80 ? `${words.slice(0, 79).trimEnd()}…` : words || 'New project';
};

const view = (record: ProjectRecord): ProjectView => ({
  project: {
    id: record.id,
    title: record.title,
    description: record.description,
    status: record.status,
    version: record.version,
    source: record.source,
    conversationId: record.conversationId,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  },
  brief: record.brief,
  questions: questionsFor(record.brief),
  components: decompose(record.brief),
});

/**
 * What Omniop understood, as the assistant's first message in the linked conversation, and the
 * first one or two open questions, so planning carries on in the chat (no extra model call).
 */
const understood = (
  summary: string,
  components: ReturnType<typeof decompose>,
  questions: ReturnType<typeof questionsFor>,
) => {
  const [first, second] = questions;
  return [
    `Here's what I understood: ${summary}`,
    components.length
      ? `Parts I see: ${components.map((c) => c.name.toLowerCase()).join(', ')}.`
      : '',
    first
      ? `To work out what it will cost, ${second ? 'two quick questions' : 'one quick question'}: ${first.prompt}${second ? ` And ${second.prompt.charAt(0).toLowerCase()}${second.prompt.slice(1)}` : ''}`
      : 'I have what I need to design options. Say "show me the options" when you\'re ready.',
    first
      ? 'Answer in your own words, or say "just show me the options" and I\'ll use sensible defaults.'
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
};

/** Project intake: a description becomes a validated, versioned brief through one guarded model call. */
export function registerProjectRoutes(
  app: App,
  deps: {
    db: Database;
    provider: ModelProvider | null;
    guard: SpendGuard;
    model: { provider: string; model: string };
    quotas: Quotas;
  },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const write = [requireSameOrigin, requireViewer];
  const notFound = (request: FastifyRequest, reply: FastifyReply) =>
    reply.code(404).send(errorBody('not_found', 'Not found.', request.id));

  app.get(
    '/v1/projects',
    { preHandler: requireViewer, schema: { response: { 200: ProjectList } } },
    async (request) => ({
      projects: (await listProjects(deps.db, viewerOf(request).workspaceId)).map((p) => ({
        ...p,
        updatedAt: p.updatedAt.toISOString(),
      })),
    }),
  );

  app.post(
    '/v1/projects',
    {
      preHandler: write,
      config: { rateLimit: { max: 10, timeWindow: 60_000 } },
      schema: { body: CreateProjectRequest },
    },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const quota = await deps.quotas.check('projects', viewer.workspaceId);
      if (quota) return reply.code(409).send(errorBody('quota_reached', quota.message, request.id));
      if (!deps.provider) {
        return reply
          .code(503)
          .send(errorBody('ai_unavailable', 'AI is not available right now.', request.id));
      }
      const description = request.body.description;
      let result: Awaited<ReturnType<typeof extractBrief>>;
      try {
        result = await extractBrief(
          guardedGenerate({
            guard: deps.guard,
            provider: deps.provider,
            model: deps.model,
            userId: viewer.userId,
            workspaceId: viewer.workspaceId,
            workflow: 'extraction',
          }),
          description,
          deps.model.model,
        );
      } catch (error) {
        if (error instanceof GuardRefusal) {
          const refusal = REFUSALS[error.reason];
          return reply
            .code(refusal.status)
            .send(errorBody(refusal.code, refusal.message, request.id));
        }
        if (error instanceof ProviderError) {
          request.log.warn({ kind: error.kind }, 'project extraction failed');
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
                .send(
                  errorBody('provider_failed', 'The analysis could not be finished.', request.id),
                );
        }
        throw error;
      }
      if (!result.ok && result.reason === 'not_a_project') {
        // A greeting or a question: nothing is saved, and the web app opens a normal chat with it.
        return reply
          .code(422)
          .send(
            errorBody(
              'not_a_project',
              "That doesn't describe something to build, so it was sent to the chat instead.",
              request.id,
            ),
          );
      }
      if (!result.ok) {
        return reply
          .code(422)
          .send(
            errorBody(
              'not_understood',
              "Omniop couldn't turn that description into a project brief. Try describing what people will do with it.",
              request.id,
            ),
          );
      }
      const title = titleOf(description);
      const conversation = await createConversation(
        deps.db,
        viewer.workspaceId,
        viewer.userId,
        title.slice(0, 60),
      );
      await appendMessage(deps.db, viewer.workspaceId, {
        conversationId: conversation.id,
        role: 'user',
        content: description,
        status: 'complete',
      });
      await appendMessage(deps.db, viewer.workspaceId, {
        conversationId: conversation.id,
        role: 'assistant',
        content: understood(
          result.brief.summary,
          decompose(result.brief),
          questionsFor(result.brief),
        ),
        status: 'complete',
      });
      const record = await createProject(deps.db, viewer.workspaceId, viewer.userId, {
        title,
        description,
        brief: result.brief,
        conversationId: conversation.id,
      });
      return reply.code(201).send(view(record));
    },
  );

  app.get(
    '/v1/projects/:id',
    { preHandler: requireViewer, schema: { params: Id } },
    async (request, reply) => {
      const record = await getProject(deps.db, viewerOf(request).workspaceId, request.params.id);
      return record ? view(record) : notFound(request, reply);
    },
  );

  app.put(
    '/v1/projects/:id/brief',
    { preHandler: write, schema: { params: Id, body: UpdateBriefRequest } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const current = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!current) return notFound(request, reply);
      const brief = markEdits(current.brief, request.body.brief);
      await addBriefVersion(
        deps.db,
        viewer.workspaceId,
        current.id,
        viewer.userId,
        brief,
        'edited',
      );
      const record = await getProject(deps.db, viewer.workspaceId, current.id);
      return record ? view(record) : notFound(request, reply);
    },
  );

  app.post(
    '/v1/projects/:id/answers',
    { preHandler: write, schema: { params: Id, body: AnswersRequest } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      const current = await getProject(deps.db, viewer.workspaceId, request.params.id);
      if (!current) return notFound(request, reply);
      let brief: typeof current.brief;
      try {
        brief = applyAnswers(current.brief, request.body.answers);
      } catch {
        return reply
          .code(400)
          .send(
            errorBody(
              'invalid_answer',
              'One of the answers does not fit its question.',
              request.id,
            ),
          );
      }
      await addBriefVersion(
        deps.db,
        viewer.workspaceId,
        current.id,
        viewer.userId,
        brief,
        'answered',
      );
      const record = await getProject(deps.db, viewer.workspaceId, current.id);
      return record ? view(record) : notFound(request, reply);
    },
  );

  app.post(
    '/v1/projects/:id/confirm',
    { preHandler: write, schema: { params: Id } },
    async (request, reply) => {
      const viewer = viewerOf(request);
      if (!(await setStatus(deps.db, viewer.workspaceId, request.params.id, 'confirmed'))) {
        return notFound(request, reply);
      }
      const record = await getProject(deps.db, viewer.workspaceId, request.params.id);
      return record ? view(record) : notFound(request, reply);
    },
  );

  app.delete(
    '/v1/projects/:id',
    { preHandler: write, schema: { params: Id } },
    async (request, reply) =>
      (await deleteProject(deps.db, viewerOf(request).workspaceId, request.params.id))
        ? reply.code(204).send()
        : notFound(request, reply),
  );
}
