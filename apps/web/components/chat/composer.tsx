'use client';

import { MESSAGE_MAX_LENGTH } from '@omniop/contracts';
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { en } from '../../lib/i18n/en';
import { ArrowUpIcon, StopIcon } from './icons';

/** The message box. Enter sends, Shift+Enter adds a line; while a reply streams, Send is Stop. */
export function ChatComposer(props: {
  streaming: boolean;
  disabled?: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  autoFocus?: boolean;
  /** Fine print under the box (e.g. the free AI plan notice). */
  footer?: ReactNode;
}) {
  const t = en.chat;
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Grow with the text up to the CSS max height; an empty box returns to one line.
    el.style.height = 'auto';
    if (text) el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  useEffect(() => {
    if (props.autoFocus) ref.current?.focus({ preventScroll: true });
  }, [props.autoFocus]);

  function send() {
    const message = text.trim();
    if (!message || props.streaming || props.disabled) return;
    props.onSend(message);
    setText('');
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  const left = MESSAGE_MAX_LENGTH - text.length;
  const ready = text.trim() !== '' && !props.disabled;

  return (
    <div>
      <form
        onSubmit={onSubmit}
        className="chat-composer flex items-end gap-2 rounded-[1.75rem] border border-line-strong bg-surface p-2 pl-3 transition-colors duration-200 focus-within:border-focus"
      >
        <label htmlFor={`${id}-message`} className="sr-only">
          {t.promptLabel}
        </label>
        <textarea
          ref={ref}
          id={`${id}-message`}
          rows={1}
          value={text}
          maxLength={MESSAGE_MAX_LENGTH}
          placeholder={t.placeholder}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          className="max-h-60 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-[1.0625rem] text-fg outline-none placeholder:text-faint"
        />
        {props.streaming ? (
          <button
            type="button"
            aria-label={t.stop}
            onClick={props.onStop}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line-strong text-fg transition-colors duration-150 hover:bg-raised"
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="submit"
            aria-label={t.send}
            disabled={!ready}
            data-ready={ready ? '' : undefined}
            className="chat-send inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent disabled:bg-raised disabled:text-faint"
          >
            <ArrowUpIcon />
          </button>
        )}
      </form>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 pt-2 text-faint text-xs">
        <p id={`${id}-hint`} className="hidden sm:block">
          {t.sendHint}
        </p>
        {left <= 200 ? (
          <p aria-live="polite" className={left <= 50 ? 'text-danger-fg' : undefined}>
            {t.charsLeft(left)}
          </p>
        ) : null}
      </div>
      {props.footer}
    </div>
  );
}
