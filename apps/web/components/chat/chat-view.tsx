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
import { nextQuestions } from '../../lib/chat-follow-ups';
import { startStream } from '../../lib/chat-stream';
import { en } from '../../lib/i18n/en';
import { ChatSidebar } from './chat-sidebar';
import { ChatComposer } from './composer';
import { ArrowRightIcon, ReplyMark, TrashIcon } from './icons';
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
  // Next questions fit the latest reply and never repeat what was already asked (ADR-061).
  const asked = messages.filter((m) => m.role === 'user').map((m) => m.content);
  const previousReply = [...messages]
    .reverse()
    .filter((m) => m.role === 'assistant' && m.status === 'complete')[1];
  const offeredBefore = previousReply ? nextQuestions(previousReply.content, asked) : [];
  const followUps =
    !streaming && !missing && last?.role === 'assistant' && last.status === 'complete'
      ? [
          ...(project?.status === 'draft' ? [t.showOptions] : []),
          ...nextQuestions(last.content, asked, offeredBefore),
        ]
      : project?.status === 'draft' && !streaming && !missing && messages.length > 0
        ? [t.showOptions]
        : [];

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
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line-strong px-4 text-sm md:hidden"
            >
              {listOpen ? t.hideList : t.showList}
            </button>
            <h1
              className={
                empty
                  ? 'sr-only'
                  : 'order-last w-full min-w-0 truncate font-medium text-lg tracking-[-0.02em] md:order-none md:w-auto md:flex-1'
              }
            >
              {conversation?.title ?? t.title}
            </h1>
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
                className="chat-tip chat-tip-below inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-raised hover:text-danger-fg disabled:opacity-50"
              >
                <TrashIcon />
              </button>
            ) : null}
          </div>

          {project ? (
            <div className="chat-rise mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-line bg-surface px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[length:var(--o-text-label)] uppercase leading-none tracking-[var(--o-tracking-label)] ${project.status === 'confirmed' ? 'border-focus text-accent-fg' : 'border-line-strong text-muted'}`}
                >
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
                  {project.status === 'confirmed' ? t.planningDone : t.planning}
                </span>
                <p className="min-w-0 break-words text-sm">
                  <span className="sr-only">
                    {project.status === 'confirmed' ? t.planningDone : t.planning}:{' '}
                  </span>
                  {project.title}
                </p>
              </div>
              <a
                href={`/projects/${project.id}`}
                className="group/plan inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-accent px-4 font-medium text-on-accent text-sm"
              >
                {t.openPlan}
                <span className="transition-transform duration-200 group-hover/plan:translate-x-0.5">
                  <ArrowRightIcon />
                </span>
              </a>
            </div>
          ) : null}

          <div className="flex-1 space-y-8 py-6" aria-live="polite" aria-busy={streaming}>
            {missing ? <p className="text-muted">{t.notFound}</p> : null}
            {empty ? (
              <div className="flex min-h-[58dvh] flex-col items-center justify-center py-8 text-center">
                <div className="chat-hero-glow relative">
                  <ReplyMark live className="chat-hero-mark size-20 sm:size-24" />
                </div>
                <p className="chat-rise mt-7 font-mono text-[length:var(--o-text-label)] text-accent-fg uppercase tracking-[var(--o-tracking-label)]">
                  {t.hello}
                </p>
                <p className="chat-rise mt-3 font-medium text-4xl tracking-[-0.04em] sm:text-5xl">
                  {t.emptyTitle}
                </p>
                <p className="chat-rise mx-auto mt-4 max-w-xl text-lg text-muted">{t.emptyLede}</p>
                <ul
                  className="chat-rise mt-6 flex flex-wrap justify-center gap-2"
                  aria-label={t.canLabel}
                >
                  {t.can.map((item) => (
                    <li
                      key={item}
                      className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3.5 py-1.5 text-muted text-sm backdrop-blur"
                    >
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
                      {item}
                    </li>
                  ))}
                </ul>
                <div className="mt-10 w-full">
                  <h2 className="sr-only">{t.startersLabel}</h2>
                  <ul className="grid gap-3 text-left sm:grid-cols-2">
                    {t.starters.map((starter, index) => (
                      <li
                        key={starter.title}
                        className="chat-rise"
                        style={{ animationDelay: `${120 + index * 60}ms` }}
                      >
                        <button
                          type="button"
                          onClick={() => void send(starter.prompt)}
                          className="chat-card group/card flex h-full w-full flex-col gap-2 rounded-2xl border border-line bg-surface/80 p-5 text-left backdrop-blur"
                        >
                          <span className="flex items-center justify-between gap-2 font-mono text-[length:var(--o-text-label)] text-accent-fg uppercase tracking-[var(--o-tracking-label)]">
                            {starter.title}
                            <span className="opacity-0 transition-all duration-200 group-hover/card:translate-x-0.5 group-hover/card:opacity-100 group-focus-visible/card:opacity-100">
                              <ArrowRightIcon />
                            </span>
                          </span>
                          <span className="text-base text-fg leading-relaxed">
                            {starter.prompt}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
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
              <p
                role="alert"
                className="rounded-xl border border-line px-4 py-2.5 text-danger-fg text-sm"
              >
                {error}
              </p>
            ) : null}
            {followUps.length > 0 ? (
              <div className="chat-rise">
                <h2 className="sr-only">{t.followUpsLabel}</h2>
                <ul className="chat-chips -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
                  {followUps.map((text) => (
                    <li key={text}>
                      <button
                        type="button"
                        onClick={() => void send(text)}
                        className={`chat-chip inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-sm ${text === t.showOptions ? 'border-focus text-accent-fg' : 'border-line-strong text-muted'}`}
                      >
                        {text}
                      </button>
                    </li>
                  ))}
                </ul>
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
    </div>
  );
}
