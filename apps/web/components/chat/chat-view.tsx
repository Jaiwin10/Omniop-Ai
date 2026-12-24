'use client';

import {
  type ChatMessage,
  ConversationDetail,
  type ConversationProject,
  ConversationSummary,
} from '@omniop/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AiProviderTier } from '../../lib/ai-tier';
import { apiRequest } from '../../lib/api';
import { startStream } from '../../lib/chat-stream';
import { en } from '../../lib/i18n/en';
import { ArrowRightIcon, ReplyMark, TrashIcon } from '../icons';
import { ChatSidebar } from './chat-sidebar';
import { ChatComposer } from './composer';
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
export function ChatView({
  conversationId,
  aiTier = 'paid',
}: {
  conversationId: string | null;
  /** The AI plan in use: the sidebar says how data is used on it. */
  aiTier?: AiProviderTier;
}) {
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
  const empty = !loading && !missing && messages.length === 0;

  return (
    <div className="chat-shell flex w-full flex-1">
      <aside
        id="chat-conversations"
        className={`${listOpen ? 'flex' : 'hidden'} chat-sidebar w-full shrink-0 flex-col px-4 pt-4 pb-3 md:sticky md:top-0 md:flex md:h-[calc(100dvh-4.75rem)] md:w-72 md:border-line md:border-r lg:w-80`}
      >
        <ChatSidebar activeId={conversation?.id ?? null} refreshKey={refreshKey} tier={aiTier} />
      </aside>
      <div className={`${listOpen ? 'hidden' : 'flex'} chat-main relative min-w-0 flex-1 md:flex`}>
        <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-1 flex-col px-4 pb-2 md:px-8">
          <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-2">
            <button
              type="button"
              aria-expanded={listOpen}
              aria-controls="chat-conversations"
              onClick={() => setListOpen((open) => !open)}
              className="btn btn-plain whitespace-nowrap md:hidden"
            >
              {listOpen ? t.hideList : t.showList}
            </button>
            {empty ? null : (
              <h1 className="order-last w-full min-w-0 truncate font-medium text-lg tracking-[-0.02em] md:order-none md:w-auto md:flex-1">
                {conversation?.title ?? t.title}
              </h1>
            )}
            {conversation ? (
              <button
                type="button"
                disabled={streaming}
                aria-label={t.delete}
                data-tip={t.delete}
                onClick={async () => {
                  if (!window.confirm(t.confirmDelete)) return;
                  const result = await apiRequest(`/v1/chat/conversations/${conversation.id}`, {
                    method: 'DELETE',
                  });
                  if (result.ok) window.location.assign('/chat');
                  else setError(t.errors.generic);
                }}
                className="btn-icon chat-tip chat-tip-below chat-tip-end hover:text-danger-fg disabled:opacity-50"
              >
                <TrashIcon />
              </button>
            ) : null}
          </div>

          {project ? (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-line border-b pt-1 pb-4">
              <p className="min-w-0 break-words">
                <span className="text-muted">
                  {project.status === 'confirmed' ? t.planningDone : t.planning}:
                </span>{' '}
                {project.title}
              </p>
              <a
                href={`/projects/${project.id}`}
                className={`btn shrink-0 ${project.status === 'confirmed' ? 'btn-primary' : 'btn-plain'}`}
              >
                {t.openPlan}
              </a>
            </div>
          ) : null}

          <div className="flex-1 space-y-8 py-6" aria-live="polite" aria-busy={streaming}>
            {missing ? <p className="text-muted">{t.notFound}</p> : null}
            {empty ? (
              <div className="flex min-h-[62dvh] flex-col justify-end pb-2">
                <ReplyMark live className="size-12" />
                <h1 className="mt-6 font-medium text-4xl leading-[1.05] tracking-[-0.035em] sm:text-5xl">
                  {t.emptyTitle}
                </h1>
                <p className="mt-4 max-w-[56ch] text-lg text-muted leading-relaxed">
                  {t.emptyLede}
                </p>
                <h2 className="mt-12 font-medium text-sm">{t.startersLabel}</h2>
                <ul className="mt-2">
                  {t.starters.map((starter) => (
                    <li key={starter} className="border-line border-t">
                      <button
                        type="button"
                        onClick={() => void send(starter)}
                        className="group/start flex min-h-12 w-full items-center justify-between gap-6 py-2.5 text-left text-muted leading-relaxed transition-colors duration-150 hover:text-fg"
                      >
                        {starter}
                        <span className="shrink-0 text-faint group-hover/start:text-fg">
                          <ArrowRightIcon />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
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

          <div className="chat-dock sticky bottom-0 z-10 space-y-3 pt-6 pb-3">
            {error ? (
              <p role="alert" className="notice text-danger-fg">
                {error}
              </p>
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
    </div>
  );
}
