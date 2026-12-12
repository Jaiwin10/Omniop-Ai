import {
  ConversationDetail,
  ConversationList,
  ConversationQuery,
  ConversationSummary,
  CreateConversationRequest,
  EditMessageRequest,
  FeedbackRequest,
  RenameConversationRequest,
  SendMessageRequest,
} from '@omniop/contracts';
import type { Database } from '@omniop/db';
import type { ChatTurn, ModelProvider, ToolCall } from '@omniop/providers';
import { inputBound, type SpendGuard } from '@omniop/spend';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { rateLimitKey } from '../../plugins/rate-key';
import { REFUSALS } from '../ai/refusals';
import { type Viewer, viewerOf } from '../auth/viewer';
import type { Quotas } from '../plans/quotas';
import {
  createProjectTools,
  PROJECT_TOOLS,
  planningPrompt,
  projectForConversation,
} from './planning';
import { historyFor, NEW_CHAT_TITLE, SYSTEM_PROMPT, titleFrom } from './prompt';
import {
  appendMessage,
  createConversation,
  deleteConversation,
  getConversation,
  getMessage,
  listConversations,
  messageView,
  renameConversation,
  setFeedback,
  truncateAfter,
  updateMessage,
} from './store';
import { replyBounds, streamReply } from './stream';
import { CATALOG_TOOLS, type CatalogLookups, createCatalogTools } from './tools';

export type ChatDeps = {
  db: Database;
  provider: ModelProvider | null;
  guard: SpendGuard;
  model: { provider: string; model: string };
  now: () => Date;
  /** The model catalogue, so replies can look facts up (omitted: replies answer from the conversation only). */
  catalog?: CatalogLookups;
  /** Plan limits, so a project conversation can design options under the same quota as its page. */
  quotas?: Quotas;
};

const Id = z.object({ id: z.uuid() });
const STREAM_LIMIT = {
  rateLimit: {
    max: 20,
    timeWindow: 60_000,
    keyGenerator: rateLimitKey,
  },
};

export function registerChatRoutes(app: App, deps: ChatDeps): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const write = [requireSameOrigin, requireViewer];
  const catalogRun = deps.catalog ? createCatalogTools(deps.catalog) : null;

  /** The prompt and tools for one reply: a conversation that belongs to a project also plans it. */
  async function setupFor(viewer: Viewer, conversationId: string) {
    const project = deps.quotas
      ? await projectForConversation(deps.db, viewer.workspaceId, conversationId)
      : null;
    if (!project || !deps.quotas) {
      return {
        system: SYSTEM_PROMPT,
        tools: catalogRun ? { specs: CATALOG_TOOLS, run: catalogRun } : undefined,
      };
    }
    const runProject = createProjectTools(
      { db: deps.db, now: deps.now, quotas: deps.quotas },
      viewer,
      project.id,
    );
    return {
      system: `${SYSTEM_PROMPT}\n\n${planningPrompt(project)}`,
      tools: {
        specs: [...(catalogRun ? CATALOG_TOOLS : []), ...PROJECT_TOOLS],
        run: (call: ToolCall) =>
          call.name === 'update_project' || !catalogRun ? runProject(call) : catalogRun(call),
      },
    };
  }
  const notFound = (request: FastifyRequest, reply: FastifyReply) =>
    reply.code(404).send(errorBody('not_found', 'Not found.', request.id));

  /**
   * Everything a reply needs before streaming: a provider and a reservation. Refusals are plain
   * JSON (nothing is saved); on success `commit` makes the conversation changes, then streams.
   */
  async function reply(
    request: FastifyRequest,
    response: FastifyReply,
    input: {
      viewer: Viewer;
      conversationId: string;
      turns: ChatTurn[];
      commit: () => Promise<Record<string, unknown>>;
    },
  ) {
    if (!deps.provider) {
      return response
        .code(503)
        .send(errorBody('ai_unavailable', 'AI is not available right now.', request.id));
    }
    const { system, tools } = await setupFor(input.viewer, input.conversationId);
    const bounds = replyBounds(inputBound(system, input.turns), tools);
    const reservation = await deps.guard.reserve({
      userId: input.viewer.userId,
      workspaceId: input.viewer.workspaceId,
      workflow: 'chat',
      provider: deps.model.provider,
      model: deps.model.model,
      inputBound: bounds.inputTokens,
      maxOutputTokens: bounds.outputTokens,
    });
    if (!reservation.ok) {
      const refusal = REFUSALS[reservation.reason];
      return response
        .code(refusal.status)
        .send(errorBody(refusal.code, refusal.message, request.id));
    }
    const start = await input.commit();
    const assistant = await appendMessage(deps.db, input.viewer.workspaceId, {
      conversationId: input.conversationId,
      role: 'assistant',
      content: '',
      status: 'streaming',
      // Who actually answers: the scripted stand-in (development and tests) is named as such,
      // never as the configured model it is priced like.
      ...(deps.provider.id === 'fake'
        ? { providerId: 'fake', modelKey: 'stand-in' }
        : { providerId: deps.model.provider, modelKey: deps.model.model }),
    });
    await updateMessage(deps.db, input.viewer.workspaceId, assistant.id, {
      spendId: reservation.id,
    });
    await streamReply({
      request,
      reply: response,
      db: deps.db,
      provider: deps.provider,
      guard: deps.guard,
      model: deps.model.model,
      workspaceId: input.viewer.workspaceId,
      turns: input.turns,
      bounds,
      ...(tools ? { tools } : {}),
      system,
      spendId: reservation.id,
      assistantMessageId: assistant.id,
      start: { ...start, assistantMessageId: assistant.id },
    });
  }

  app.get(
    '/v1/chat/conversations',
    {
      preHandler: requireViewer,
      schema: { querystring: ConversationQuery, response: { 200: ConversationList } },
    },
    async (request) => listConversations(deps.db, viewerOf(request).workspaceId, request.query),
  );

  app.post(
    '/v1/chat/conversations',
    {
      preHandler: write,
      schema: { body: CreateConversationRequest, response: { 201: ConversationSummary } },
    },
    async (request, response) => {
      const viewer = viewerOf(request);
      const title = request.body.text ? titleFrom(request.body.text) : NEW_CHAT_TITLE;
      const created = await createConversation(deps.db, viewer.workspaceId, viewer.userId, title);
      return response.code(201).send(created);
    },
  );

  app.get(
    '/v1/chat/conversations/:id',
    { preHandler: requireViewer, schema: { params: Id, response: { 200: ConversationDetail } } },
    async (request, response) => {
      const workspaceId = viewerOf(request).workspaceId;
      const detail = await getConversation(deps.db, workspaceId, request.params.id, deps.now());
      if (!detail) return notFound(request, response);
      const project = await projectForConversation(deps.db, workspaceId, request.params.id);
      return {
        ...detail,
        project: project ? { id: project.id, title: project.title, status: project.status } : null,
      };
    },
  );

  app.patch(
    '/v1/chat/conversations/:id',
    {
      preHandler: write,
      schema: {
        params: Id,
        body: RenameConversationRequest,
        response: { 200: ConversationSummary },
      },
    },
    async (request, response) => {
      const workspaceId = viewerOf(request).workspaceId;
      const renamed = await renameConversation(
        deps.db,
        workspaceId,
        request.params.id,
        request.body.title,
      );
      if (!renamed) return notFound(request, response);
      const detail = await getConversation(deps.db, workspaceId, request.params.id, deps.now());
      return detail?.conversation ?? notFound(request, response);
    },
  );

  app.delete(
    '/v1/chat/conversations/:id',
    { preHandler: write, schema: { params: Id } },
    async (request, response) => {
      const deleted = await deleteConversation(
        deps.db,
        viewerOf(request).workspaceId,
        request.params.id,
      );
      return deleted ? response.code(204).send() : notFound(request, response);
    },
  );

  app.post(
    '/v1/chat/conversations/:id/messages',
    {
      preHandler: write,
      config: STREAM_LIMIT,
      schema: { params: Id, body: SendMessageRequest },
    },
    async (request, response) => {
      const viewer = viewerOf(request);
      const detail = await getConversation(
        deps.db,
        viewer.workspaceId,
        request.params.id,
        deps.now(),
      );
      if (!detail) return notFound(request, response);
      const text = request.body.text;
      const turns = historyFor([
        ...detail.messages,
        { role: 'user', content: text, status: 'complete' },
      ]);
      return reply(request, response, {
        viewer,
        conversationId: detail.conversation.id,
        turns,
        commit: async () => {
          if (detail.messages.length === 0 && detail.conversation.title === NEW_CHAT_TITLE) {
            await renameConversation(
              deps.db,
              viewer.workspaceId,
              detail.conversation.id,
              titleFrom(text),
            );
          }
          const user = await appendMessage(deps.db, viewer.workspaceId, {
            conversationId: detail.conversation.id,
            role: 'user',
            content: text,
            status: 'complete',
          });
          return { userMessage: messageView(user) };
        },
      });
    },
  );

  app.post(
    '/v1/chat/messages/:id/regenerate',
    { preHandler: write, config: STREAM_LIMIT, schema: { params: Id } },
    async (request, response) => {
      const viewer = viewerOf(request);
      const message = await getMessage(deps.db, viewer.workspaceId, request.params.id);
      if (message?.role !== 'assistant') return notFound(request, response);
      const detail = await getConversation(
        deps.db,
        viewer.workspaceId,
        message.conversationId,
        deps.now(),
      );
      if (!detail) return notFound(request, response);
      const index = detail.messages.findIndex((m) => m.id === message.id);
      const before = detail.messages.slice(0, index);
      const previous = before.at(-1);
      if (!previous) return notFound(request, response);
      return reply(request, response, {
        viewer,
        conversationId: message.conversationId,
        turns: historyFor(before),
        commit: async () => {
          await truncateAfter(deps.db, viewer.workspaceId, message.conversationId, previous.id);
          return { replaced: message.id };
        },
      });
    },
  );

  app.post(
    '/v1/chat/messages/:id/edit',
    { preHandler: write, config: STREAM_LIMIT, schema: { params: Id, body: EditMessageRequest } },
    async (request, response) => {
      const viewer = viewerOf(request);
      const message = await getMessage(deps.db, viewer.workspaceId, request.params.id);
      if (message?.role !== 'user') return notFound(request, response);
      const detail = await getConversation(
        deps.db,
        viewer.workspaceId,
        message.conversationId,
        deps.now(),
      );
      if (!detail) return notFound(request, response);
      const index = detail.messages.findIndex((m) => m.id === message.id);
      const text = request.body.text;
      return reply(request, response, {
        viewer,
        conversationId: message.conversationId,
        turns: historyFor([
          ...detail.messages.slice(0, index),
          { role: 'user', content: text, status: 'complete' },
        ]),
        commit: async () => {
          await updateMessage(deps.db, viewer.workspaceId, message.id, { content: text });
          await truncateAfter(deps.db, viewer.workspaceId, message.conversationId, message.id);
          const edited = await getMessage(deps.db, viewer.workspaceId, message.id);
          return { userMessage: edited ? messageView(edited) : null };
        },
      });
    },
  );

  app.put(
    '/v1/chat/messages/:id/feedback',
    { preHandler: write, schema: { params: Id, body: FeedbackRequest } },
    async (request, response) => {
      const viewer = viewerOf(request);
      const saved = await setFeedback(
        deps.db,
        viewer.workspaceId,
        viewer.userId,
        request.params.id,
        {
          rating: request.body.rating,
          comment: request.body.comment ?? null,
        },
      );
      return saved ? response.code(204).send() : notFound(request, response);
    },
  );
}
