import { createHash } from 'node:crypto';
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
import type { ChatTurn, ModelProvider } from '@omniop/providers';
import { inputBound, type RefusalReason, type SpendGuard } from '@omniop/spend';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { type Viewer, viewerOf } from '../auth/viewer';
import { historyFor, MAX_OUTPUT_TOKENS, NEW_CHAT_TITLE, SYSTEM_PROMPT, titleFrom } from './prompt';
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
import { streamReply } from './stream';

export type ChatDeps = {
  db: Database;
  provider: ModelProvider | null;
  guard: SpendGuard;
  model: { provider: string; model: string };
  now: () => Date;
};

const Id = z.object({ id: z.uuid() });
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?omniop\.session_token=([^;]+)/;

/**
 * Replies are limited per person, not per address: behind the web proxy everyone shares one
 * address. The key is a hash of the session cookie, so no token is kept in memory as-is.
 */
const STREAM_LIMIT = {
  rateLimit: {
    max: 20,
    timeWindow: 60_000,
    keyGenerator: (request: FastifyRequest) => {
      const token = SESSION_COOKIE.exec(request.headers.cookie ?? '')?.[1];
      return token ? `chat:${createHash('sha256').update(token).digest('hex')}` : request.ip;
    },
  },
};

const REFUSALS: Record<RefusalReason, { status: number; code: string; message: string }> = {
  paused: { status: 503, code: 'ai_paused', message: 'AI is paused by an administrator.' },
  monthly_cap: {
    status: 429,
    code: 'ai_budget_reached',
    message: "Omniop has reached this month's AI budget.",
  },
  user_daily: {
    status: 429,
    code: 'ai_quota_reached',
    message: "You've reached today's AI limit.",
  },
  workflow_daily: {
    status: 429,
    code: 'ai_quota_reached',
    message: "You've reached today's chat limit.",
  },
  unpriced: { status: 503, code: 'ai_unavailable', message: 'AI is not available right now.' },
};

export function registerChatRoutes(app: App, deps: ChatDeps): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const write = [requireSameOrigin, requireViewer];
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
    const bound = inputBound(SYSTEM_PROMPT, input.turns);
    const reservation = await deps.guard.reserve({
      userId: input.viewer.userId,
      workspaceId: input.viewer.workspaceId,
      workflow: 'chat',
      provider: deps.model.provider,
      model: deps.model.model,
      inputBound: bound,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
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
      providerId: deps.model.provider,
      modelKey: deps.model.model,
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
      inputBound: bound,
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
      const detail = await getConversation(
        deps.db,
        viewerOf(request).workspaceId,
        request.params.id,
        deps.now(),
      );
      return detail ?? notFound(request, response);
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
