'use client';

import {
  type ChatMessage,
  ConversationDetail,
  type ConversationProject,
  ConversationSummary,
} from '@omniop/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { startStream } from '../../lib/chat-stream';
import { en } from '../../lib/i18n/en';
import { ChatComposer } from './composer';
import { ConversationList } from './conversation-list';
import { MessageView } from './message';

/** Hands a first message from the welcome screen to the chat page (never put in a URL). */
export const PENDING_CHAT_KEY = 'omniop.chat.pending';

const TEMP = 'pending';
const now = () => new Date().toISOString();

function firstOfNextMonth(): string {
  const at = new Date();
  const next = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 1));
  return new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(
    next,
  );
}

function errorText(code: string): string {
  const t = en.chat.errors;
  if (code === 'ai_budget_reached') return t.ai_budget_reached(firstOfNextMonth());
  if (code === 'ai_quota_reached' || code === 'ai_paused' || code === 'ai_unavailable')
    return t[code];
  if (code === 'rate_limited') return t.rate_limited;
  return t.generic;
}

const draftMessage = (
  conversationId: string,
  role: ChatMessage['role'],
  content: string,
): ChatMessage => ({
  id: `${TEMP}-${role}`,
  conversationId,
  role,
  content,
  status: role === 'assistant' ? 'streaming' : 'complete',
  errorCode: null,
  model: null,
  createdAt: now(),
  feedback: null,
});

/** One conversation: loads it, streams replies, and offers stop, regenerate, edit, copy and feedback. */
export function ChatView({ conversationId }: { conversationId: string | null }) {
  const t = en.chat;
  const [conversation, setConversation] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(conversationId !== null);
  const [missing, setMissing] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [lookingUp, setLookingUp] = useState<boolean | 'project'>(false);
  const [project, setProject] = useState<ConversationProject | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  const load = useCallback(async (id: string) => {
    const result = await apiRequest(`/v1/chat/conversations/${id}`, {}, ConversationDetail);
    setLoading(false);
    if (!result.ok) {
      if (result.status === 404) setMissing(true);
      else setError(en.chat.loadFailed);
      return;
    }
    setConversation(result.data.conversation);
    setMessages(result.data.messages);
    setProject(result.data.project ?? null);
  }, []);

  /** After a reply that changed the project, show its new state (e.g. options designed). */
  const refreshProject = useCallback(async (id: string) => {
    const result = await apiRequest(`/v1/chat/conversations/${id}`, {}, ConversationDetail);
    if (result.ok) setProject(result.data.project ?? null);
  }, []);

  useEffect(() => {
    if (conversationId) void load(conversationId);
  }, [conversationId, load]);

  // Follow a growing reply only while the reader is already near the bottom.
  useEffect(() => {
    const nearBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 240;
    if (messages.length > 0 && nearBottom) bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  /** Streams one reply. `before` is what the conversation shows while waiting. */
  const run = useCallback(
    async (id: string, path: string, body: unknown, before: ChatMessage[]) => {
      setError(null);
      setStreaming(true);
      const abort = new AbortController();
      controller.current = abort;
      setMessages([...before, draftMessage(id, 'assistant', '')]);
      const setAssistant = (update: (m: ChatMessage) => ChatMessage) =>
        setMessages((list) =>
          list.map((m) => (m.role === 'assistant' && m === list.at(-1) ? update(m) : m)),
        );
      const result = await startStream(path, body, abort.signal);
      if (!result.ok) {
        setStreaming(false);
        if (result.code === 'aborted') return void load(id);
        setMessages(before.filter((m) => !m.id.startsWith(TEMP)));
        setError(errorText(result.code));
        if (before.some((m) => m.id.startsWith(TEMP))) await load(id);
        return;
      }
      let changedProject = false;
      try {
        for await (const event of result.events) {
          const data = event.data;
          if (event.event === 'start') {
            const user = data.userMessage as ChatMessage | undefined;
            if (user) setMessages((list) => list.map((m) => (m.id === `${TEMP}-user` ? user : m)));
            const assistantId = data.assistantMessageId as string | undefined;
            if (assistantId) setAssistant((m) => ({ ...m, id: assistantId }));
          } else if (event.event === 'lookup') {
            const forProject = data.tool === 'update_project';
            if (forProject) changedProject = true;
            setLookingUp(forProject ? 'project' : true);
          } else if (event.event === 'delta') {
            setLookingUp(false);
            setAssistant((m) => ({ ...m, content: m.content + String(data.text ?? '') }));
          } else if (event.event === 'rewind') {
            // The server tries a busy round again: its cut-off text is replaced.
            const length = Number(data.length ?? 0);
            setAssistant((m) => ({ ...m, content: m.content.slice(0, length) }));
          } else if (event.event === 'done' && data.message) {
            setAssistant(() => data.message as ChatMessage);
          } else if (event.event === 'error') {
            setAssistant((m) => ({
              ...m,
              status: 'failed',
              errorCode: String(data.code ?? 'provider_failed'),
            }));
          }
        }
      } catch {
        // Stopped by the person (or the connection dropped): the server keeps the partial reply.
        setAssistant((m) => ({ ...m, status: 'stopped' }));
        window.setTimeout(() => void load(id), 400);
      } finally {
        setStreaming(false);
        setLookingUp(false);
        controller.current = null;
        setRefreshKey((k) => k + 1);
        if (changedProject) void refreshProject(id);
      }
    },
    [load, refreshProject],
  );

  const send = useCallback(
    async (text: string) => {
      let current = conversation;
      if (!current) {
        const created = await apiRequest(
          '/v1/chat/conversations',
          { method: 'POST', json: { text } },
          ConversationSummary,
        );
        if (!created.ok) {
          setError(errorText(created.code));
          return;
        }
        current = created.data;
        setConversation(current);
        window.history.replaceState(null, '', `/chat/${current.id}`);
      }
      await run(current.id, `/v1/chat/conversations/${current.id}/messages`, { text }, [
        ...messages,
        draftMessage(current.id, 'user', text),
      ]);
    },
    [conversation, messages, run],
  );

  // A first message handed over from the welcome screen is sent once, then forgotten.
  useEffect(() => {
    if (conversationId || started.current) return;
    started.current = true;
    let pending: string | null = null;
    try {
      pending = window.sessionStorage.getItem(PENDING_CHAT_KEY);
      window.sessionStorage.removeItem(PENDING_CHAT_KEY);
    } catch {
      pending = null;
    }
    if (pending?.trim()) void send(pending.trim());
  }, [conversationId, send]);

  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const last = messages.at(-1);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 gap-6 px-5 pb-6 md:px-8">
      <aside
        id="chat-conversations"
        className={`${listOpen ? 'block' : 'hidden'} w-full shrink-0 md:block md:w-64`}
      >
        <ConversationList activeId={conversation?.id ?? null} refreshKey={refreshKey} />
      </aside>
      <div className={`${listOpen ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col md:flex`}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
          <button
            type="button"
            aria-expanded={listOpen}
            aria-controls="chat-conversations"
            onClick={() => setListOpen((open) => !open)}
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line-strong px-4 text-sm md:hidden"
          >
            {listOpen ? t.hideList : t.showList}
          </button>
          <h1 className="order-last w-full min-w-0 truncate font-medium text-xl tracking-[-0.02em] md:order-none md:w-auto md:flex-1">
            {conversation?.title ?? t.title}
          </h1>
          {conversation ? (
            <button
              type="button"
              disabled={streaming}
              onClick={async () => {
                if (!window.confirm(t.confirmDelete)) return;
                const result = await apiRequest(`/v1/chat/conversations/${conversation.id}`, {
                  method: 'DELETE',
                });
                if (result.ok) window.location.assign('/chat');
                else setError(t.errors.generic);
              }}
              className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-muted text-sm hover:bg-raised hover:text-fg disabled:opacity-50"
            >
              {t.delete}
            </button>
          ) : null}
        </div>

        {project ? (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl border border-line px-4 py-3">
            <p className="min-w-0 text-sm">
              <span className="text-muted">
                {project.status === 'confirmed' ? t.planningDone : t.planning}:{' '}
              </span>
              <span className="break-words">{project.title}</span>
            </p>
            <a
              href={`/projects/${project.id}`}
              className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-line-strong px-4 text-sm hover:bg-raised"
            >
              {t.openPlan}
            </a>
          </div>
        ) : null}

        <div className="flex-1 space-y-6 py-4" aria-live="polite" aria-busy={streaming}>
          {missing ? <p className="text-muted">{t.notFound}</p> : null}
          {!loading && !missing && messages.length === 0 ? (
            <div className="py-10 text-center">
              <p className="font-medium text-2xl tracking-[-0.02em]">{t.emptyTitle}</p>
              <p className="mx-auto mt-2 max-w-md text-muted">{t.emptyLede}</p>
            </div>
          ) : null}
          {messages.map((message) => (
            <MessageView
              key={message.id}
              message={message}
              isLast={
                message.role === 'user' ? message.id === lastUser?.id : message.id === last?.id
              }
              streaming={streaming}
              lookingUp={lookingUp && message.id === last?.id}
              onCopy={(text) => navigator.clipboard.writeText(text)}
              onRegenerate={() => {
                if (!conversation) return;
                const index = messages.findIndex((m) => m.id === message.id);
                void run(
                  conversation.id,
                  `/v1/chat/messages/${message.id}/regenerate`,
                  {},
                  messages.slice(0, index),
                );
              }}
              onEdit={(text) => {
                if (!conversation) return;
                const index = messages.findIndex((m) => m.id === message.id);
                void run(conversation.id, `/v1/chat/messages/${message.id}/edit`, { text }, [
                  ...messages.slice(0, index),
                  { ...message, content: text },
                ]);
              }}
              onFeedback={async (rating) => {
                const result = await apiRequest(`/v1/chat/messages/${message.id}/feedback`, {
                  method: 'PUT',
                  json: { rating },
                });
                if (result.ok) {
                  setMessages((list) =>
                    list.map((m) =>
                      m.id === message.id ? { ...m, feedback: { rating, comment: null } } : m,
                    ),
                  );
                }
              }}
            />
          ))}
          <div ref={bottom} />
        </div>

        <div className="sticky bottom-0 space-y-2 bg-bg pt-2 pb-2">
          {error ? (
            <p role="alert" className="text-danger-fg text-sm">
              {error}
            </p>
          ) : null}
          {project?.status === 'draft' && !streaming && !missing ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void send(t.showOptions)}
                className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm hover:bg-raised"
              >
                {t.showOptions}
              </button>
            </div>
          ) : null}
          <ChatComposer
            streaming={streaming}
            disabled={missing}
            autoFocus
            onSend={(text) => void send(text)}
            onStop={() => controller.current?.abort()}
          />
        </div>
      </div>
    </div>
  );
}
