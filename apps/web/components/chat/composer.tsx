'use client';

import { MESSAGE_MAX_LENGTH } from '@omniop/contracts';
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';

/** The message box. Enter sends, Shift+Enter adds a line; while a reply streams, Send is Stop. */
export function ChatComposer(props: {
  streaming: boolean;
  disabled?: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  autoFocus?: boolean;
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

  return (
    <form
      onSubmit={onSubmit}
      className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-2 focus-within:border-focus"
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
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="max-h-60 min-h-11 flex-1 resize-none bg-transparent px-3 py-2.5 text-fg outline-none placeholder:text-muted"
      />
      {props.streaming ? (
        <button
          type="button"
          onClick={props.onStop}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line-strong px-5 font-medium hover:bg-raised"
        >
          {t.stop}
        </button>
      ) : (
        <button
          type="submit"
          disabled={props.disabled || text.trim() === ''}
          className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-50"
        >
          {t.send}
        </button>
      )}
    </form>
  );
}
