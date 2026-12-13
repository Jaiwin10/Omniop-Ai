'use client';

import type { ChatMessage } from '@omniop/contracts';
import { splitFollowUps } from '@omniop/contracts';
import { useId, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { CheckIcon, CopyIcon, EditIcon, ReplyMark, RetryIcon, Thumb } from './icons';
import { Markdown } from './markdown';

/** Icon buttons: 44px targets, a label on hover and focus (data-tip), the name for screen readers. */
const action =
  'chat-tip inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-muted text-sm transition-colors duration-150 hover:bg-raised hover:text-fg aria-pressed:text-accent-fg';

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
        className="chat-rise ml-auto w-full max-w-[85%] space-y-2"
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
          // biome-ignore lint/a11y/noAutofocus: the person just asked to edit this message.
          autoFocus
          className="block w-full resize-y rounded-2xl border border-focus bg-surface px-4 py-3 text-fg outline-none"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="inline-flex min-h-11 items-center rounded-full px-4 text-muted text-sm hover:bg-raised hover:text-fg"
            onClick={() => setEditing(false)}
          >
            {t.cancelEdit}
          </button>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-4 font-medium text-on-accent text-sm transition-transform duration-150 active:scale-[0.97]"
          >
            {t.saveEdit}
          </button>
        </div>
      </form>
    );
  }
  return (
    <div className="chat-rise group ml-auto flex max-w-[85%] flex-col items-end">
      <h3 className="sr-only">{t.you}</h3>
      <div className="whitespace-pre-wrap break-words rounded-3xl rounded-br-lg border border-line bg-raised px-4 py-2.5 text-fg leading-relaxed">
        {message.content}
      </div>
      {isLast && !streaming ? (
        <button
          type="button"
          aria-label={t.edit}
          data-tip={t.edit}
          className={`${action} chat-reveal`}
          onClick={() => {
            setDraft(message.content);
            setEditing(true);
          }}
        >
          <EditIcon />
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
  // The suggested next questions at the end are shown as buttons, never as part of the answer.
  const shown = splitFollowUps(message.content).text;
  const waiting = live && !shown;

  return (
    <div className="chat-rise group flex max-w-full gap-3 sm:gap-4">
      <ReplyMark live={live} className="mt-0.5 size-7 shrink-0 sm:size-8" />
      <div className="min-w-0 flex-1">
        <h3 className="sr-only">{t.omniop}</h3>
        {live && lookingUp ? (
          <p
            role="status"
            className="mb-2 inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-muted text-sm"
          >
            <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
            {lookingUp === 'project' ? t.updatingProject : t.lookingUp}
          </p>
        ) : waiting ? (
          <p className="pt-1 text-muted">{t.thinking}</p>
        ) : live ? (
          <p className="sr-only">{t.thinking}</p>
        ) : null}
        <div className={`break-words pt-0.5 text-fg leading-relaxed ${live ? 'chat-live' : ''}`}>
          {shown ? <Markdown text={shown} /> : null}
          {live && shown ? (
            <span
              aria-hidden="true"
              className="chat-caret ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[0.2em] bg-accent"
            />
          ) : null}
        </div>
        {note ? (
          <p className="mt-3 inline-flex rounded-xl border border-line px-3 py-2 text-muted text-sm">
            {note}
          </p>
        ) : null}
        {!live && !streaming ? (
          <div
            className={`mt-1 -ml-2.5 flex flex-wrap items-center gap-0.5 ${isLast ? '' : 'chat-reveal'}`}
          >
            {shown ? (
              <button
                type="button"
                className={action}
                aria-label={copied ? t.copied : t.copy}
                data-tip={copied ? t.copied : t.copy}
                onClick={async () => {
                  await onCopy(shown);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
              </button>
            ) : null}
            {isLast ? (
              unfinished ? (
                <button
                  type="button"
                  className={`${action} border border-line-strong px-4 text-fg`}
                  onClick={onRegenerate}
                >
                  <RetryIcon />
                  {t.retry}
                </button>
              ) : (
                <button
                  type="button"
                  className={action}
                  aria-label={t.regenerate}
                  data-tip={t.regenerate}
                  onClick={onRegenerate}
                >
                  <RetryIcon />
                </button>
              )
            ) : null}
            {message.status === 'complete' ? (
              <>
                <button
                  type="button"
                  className={action}
                  aria-pressed={rating === 'up'}
                  aria-label={t.helpful}
                  data-tip={t.helpful}
                  onClick={() => onFeedback('up')}
                >
                  <Thumb />
                </button>
                <button
                  type="button"
                  className={action}
                  aria-pressed={rating === 'down'}
                  aria-label={t.notHelpful}
                  data-tip={t.notHelpful}
                  onClick={() => onFeedback('down')}
                >
                  <Thumb down />
                </button>
              </>
            ) : null}
            {/* Which AI model answered stays private (ADR-062); only the test stand-in says what it is. */}
            {message.model?.startsWith('fake/') ? (
              <span className="ml-auto rounded-full border border-line px-2.5 py-1 font-mono text-[0.6875rem] text-muted">
                {t.standIn}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
