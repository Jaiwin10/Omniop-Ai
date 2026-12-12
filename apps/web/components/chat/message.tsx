'use client';

import type { ChatMessage } from '@omniop/contracts';
import { useId, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { Markdown } from './markdown';

const action =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-muted text-sm hover:bg-raised hover:text-fg aria-pressed:text-fg';

type Props = {
  message: ChatMessage;
  /** The last message of its role that can be acted on (edit / regenerate). */
  isLast: boolean;
  /** A reply is streaming somewhere in this conversation. */
  streaming: boolean;
  /** This streaming reply is looking facts up in the model catalogue. */
  /** A lookup is running: the model catalogue, or saving to the project being planned. */
  lookingUp?: boolean | 'project';
  onCopy: (text: string) => Promise<void>;
  onRegenerate: () => void;
  onFeedback: (rating: 'up' | 'down') => void;
  onEdit: (text: string) => void;
};

function ending(message: ChatMessage): string | null {
  const t = en.chat.endings;
  const code = message.errorCode as keyof typeof t | null;
  if (code && code in t) return t[code];
  if (message.status === 'stopped') return t.stopped;
  if (message.status === 'failed') return t.provider_failed;
  return null;
}

export function MessageView(props: Props) {
  const { message } = props;
  return message.role === 'user' ? <UserMessage {...props} /> : <AssistantMessage {...props} />;
}

function UserMessage({ message, isLast, streaming, onEdit }: Props) {
  const t = en.chat;
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);

  if (editing) {
    return (
      <form
        className="ml-auto w-full max-w-[85%] space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.trim()) return;
          setEditing(false);
          onEdit(draft.trim());
        }}
      >
        <label htmlFor={`${id}-edit`} className="sr-only">
          {t.editLabel}
        </label>
        <textarea
          id={`${id}-edit`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={3}
          className="block w-full resize-y rounded-2xl border border-line-strong bg-surface px-4 py-3 text-fg focus-visible:border-focus"
        />
        <div className="flex justify-end gap-2">
          <button type="button" className={action} onClick={() => setEditing(false)}>
            {t.cancelEdit}
          </button>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 font-medium text-on-accent text-sm"
          >
            {t.saveEdit}
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="ml-auto flex max-w-[85%] flex-col items-end">
      <h3 className="sr-only">{t.you}</h3>
      <div className="whitespace-pre-wrap break-words rounded-2xl bg-raised px-4 py-3 text-fg">
        {message.content}
      </div>
      {isLast && !streaming ? (
        <button
          type="button"
          className={action}
          onClick={() => {
            setDraft(message.content);
            setEditing(true);
          }}
        >
          {t.edit}
        </button>
      ) : null}
    </div>
  );
}

function AssistantMessage({
  message,
  isLast,
  streaming,
  lookingUp,
  onCopy,
  onRegenerate,
  onFeedback,
}: Props) {
  const t = en.chat;
  const [copied, setCopied] = useState(false);
  const live = message.status === 'streaming';
  const note = live ? null : ending(message);
  const unfinished = message.status === 'failed' || message.status === 'stopped';
  const rating = message.feedback?.rating ?? null;

  return (
    <div className="max-w-full">
      <h3 className="sr-only">{t.omniop}</h3>
      <div className={`break-words text-fg leading-relaxed ${live ? 'chat-live' : ''}`}>
        {message.content ? <Markdown text={message.content} /> : null}
        {live ? (
          <span
            aria-hidden="true"
            className="chat-caret ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.2em] bg-accent"
          />
        ) : null}
      </div>
      {live && lookingUp ? (
        <p role="status" className="mt-2 text-muted text-sm">
          {lookingUp === 'project' ? t.updatingProject : t.lookingUp}
        </p>
      ) : live ? (
        <p className="sr-only">{t.thinking}</p>
      ) : null}
      {note ? <p className="mt-2 text-muted text-sm">{note}</p> : null}
      {!live && !streaming ? (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {message.content ? (
            <button
              type="button"
              className={action}
              onClick={async () => {
                await onCopy(message.content);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? t.copied : t.copy}
            </button>
          ) : null}
          {isLast ? (
            <button type="button" className={action} onClick={onRegenerate}>
              {unfinished ? t.retry : t.regenerate}
            </button>
          ) : null}
          {message.status === 'complete' ? (
            <>
              <button
                type="button"
                className={action}
                aria-pressed={rating === 'up'}
                aria-label={t.helpful}
                onClick={() => onFeedback('up')}
              >
                <Thumb />
              </button>
              <button
                type="button"
                className={action}
                aria-pressed={rating === 'down'}
                aria-label={t.notHelpful}
                onClick={() => onFeedback('down')}
              >
                <Thumb down />
              </button>
            </>
          ) : null}
          {message.model ? (
            <span className="ml-auto px-2 font-mono text-muted text-xs">
              {message.model.startsWith('fake/') ? t.standIn : message.model}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Thumb({ down = false }: { down?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={down ? { transform: 'rotate(180deg)' } : undefined}
    >
      <path d="M7 11v9H4v-9h3Zm0 0 4-7a2 2 0 0 1 3 2l-1 5h5a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 21H7" />
    </svg>
  );
}
