'use client';

import { MESSAGE_MAX_LENGTH } from '@omniop/contracts';
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { ArrowUpIcon, StopIcon } from '../icons';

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
    // Not on touch screens: focus there opens the keyboard before anyone asked for it.
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (props.autoFocus && !touch) ref.current?.focus({ preventScroll: true });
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
        className="chat-composer flex items-end gap-2 rounded-2xl border bg-surface p-2 pl-3"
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
          className="max-h-60 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-[1.0625rem] text-fg outline-none placeholder:text-faint"
        />
        {props.streaming ? (
          <button
            type="button"
            aria-label={t.stop}
            onClick={props.onStop}
            className="btn-icon border border-line-strong text-fg"
          >
            <StopIcon />
          </button>
        ) : (
          <button
            type="submit"
            aria-label={t.send}
            disabled={!ready}
            data-ready={ready ? '' : undefined}
            className="chat-send inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent disabled:bg-raised disabled:text-faint"
          >
            <ArrowUpIcon />
          </button>
        )}
      </form>
      {left <= 200 ? (
        <p
          aria-live="polite"
          className={`px-4 pt-2 text-xs ${left <= 50 ? 'text-danger-fg' : 'text-faint'}`}
        >
          {t.charsLeft(left)}
        </p>
      ) : null}
    </div>
  );
}
