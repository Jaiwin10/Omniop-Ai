'use client';

import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { flyToCaret } from '../../lib/caret-flight';
import { useDraft, WELCOME_DRAFT_KEY } from '../../lib/draft';
import { CARET_FLIGHT_DELAY_MS, currentEntranceMode, shouldAutofocus } from '../../lib/entrance';
import { en } from '../../lib/i18n/en';
import { goTo } from '../../lib/navigate';
import { PENDING_CHAT_KEY } from '../chat/chat-view';
import { useViewer } from '../viewer-provider';

type Mode = 'plan' | 'chat';
const MODES: Mode[] = ['plan', 'chat'];

/**
 * `focusOnArrival`: on a first visit the mint point flies into the prompt and focuses it. Off on
 * the home page, where the prompt sits at the end of the story (focusing it would jump the page).
 */
export function Composer({ focusOnArrival = false }: { focusOnArrival?: boolean } = {}) {
  const t = en.welcome;
  const id = useId();
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<Mode>('plan');
  const viewer = useViewer();
  const signedIn = viewer.status === 'ready' && viewer.viewer !== null;
  const [draft, setDraft] = useDraft(WELCOME_DRAFT_KEY, {
    signedIn,
    known: viewer.status === 'ready',
  });
  const [status, setStatus] = useState('');
  const [offerSignIn, setOfferSignIn] = useState(false);

  // Grow with the text up to the CSS max height, then scroll inside.
  useEffect(() => {
    const el = promptRef.current;
    if (!el || draft === undefined) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  // Signature moment: on a first visit the mint point flies into the prompt and becomes its caret.
  useEffect(() => {
    const prompt = promptRef.current;
    if (!prompt || !focusOnArrival) return;
    const finePointer = window.matchMedia?.('(pointer: fine)').matches ?? false;
    if (!shouldAutofocus({ finePointer })) return;
    if (currentEntranceMode() !== 'full') {
      prompt.focus({ preventScroll: true });
      return;
    }
    const timer = window.setTimeout(() => {
      const dot = document.querySelector('.welcome-mark .focus-dot');
      // Never steal focus from someone who has already started interacting.
      if (!dot || document.activeElement !== document.body) return;
      void flyToCaret(dot, prompt);
    }, CARET_FLIGHT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [focusOnArrival]);

  function submit() {
    if (!draft.trim()) {
      setStatus(t.emptyPrompt);
      promptRef.current?.focus();
      return;
    }
    // Without session storage, chat mode falls through to the honest status below.
    if (mode === 'chat' && signedIn && openChat(draft.trim())) return;
    if (mode === 'plan' && signedIn) {
      void startProject(draft.trim());
      return;
    }
    setStatus(signedIn ? t.pendingSaved[mode] : t.pending[mode]);
    setOfferSignIn(!signedIn);
  }

  /** Moves a message into a new conversation (via session storage, never the URL). */
  function openChat(text: string): boolean {
    try {
      window.sessionStorage.setItem(PENDING_CHAT_KEY, text);
    } catch {
      return false;
    }
    setDraft('');
    goTo('/chat');
    return true;
  }

  /**
   * Plan mode, signed in: the description becomes a project; the draft is cleared once it is saved.
   * A greeting or a question is not a project, so it opens a normal chat instead (ADR-063).
   */
  async function startProject(description: string) {
    setStatus(en.projects.analysing);
    const result = await apiRequest<{ project: { id: string; conversationId: string | null } }>(
      '/v1/projects',
      { method: 'POST', json: { description } },
    );
    if (!result.ok && result.code === 'not_a_project' && openChat(description)) return;
    if (!result.ok) {
      setStatus(en.projects.errors[result.code] ?? en.projects.errors.generic ?? '');
      return;
    }
    setDraft('');
    // Planning carries on as a conversation; the project page stays one click away.
    const { id, conversationId } = result.data.project;
    goTo(conversationId ? `/chat/${conversationId}` : `/projects/${id}`);
  }

  function onPromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function fillExample(text: string) {
    setDraft(text);
    setStatus('');
    const prompt = promptRef.current;
    if (!prompt) return;
    prompt.focus();
    requestAnimationFrame(() => prompt.setSelectionRange(text.length, text.length));
  }

  return (
    <div className="w-full max-w-2xl text-left">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className="rounded-[22px] border border-line-strong bg-surface shadow-[var(--o-shadow-pop)] transition-colors duration-150 focus-within:border-focus"
      >
        <label htmlFor={id} className="sr-only">
          {t.promptLabel[mode]}
        </label>
        <textarea
          id={id}
          ref={promptRef}
          data-welcome-prompt
          rows={2}
          value={draft}
          placeholder={t.placeholder[mode]}
          onChange={(event) => {
            setDraft(event.target.value);
            if (status) setStatus('');
            setOfferSignIn(false);
          }}
          onKeyDown={onPromptKeyDown}
          className="block max-h-56 min-h-[3.5rem] w-full resize-none overflow-y-auto bg-transparent px-5 pt-4 pb-2 text-[1.0625rem] text-fg leading-relaxed caret-accent placeholder:text-faint focus:outline-none"
        />
        <div className="flex items-center justify-between gap-3 px-3 pb-3">
          <fieldset className="flex gap-1 rounded-full bg-raised p-1">
            <legend className="sr-only">{t.modeGroup}</legend>
            {MODES.map((value) => (
              <label
                key={value}
                className={`flex min-h-11 cursor-pointer items-center rounded-full px-4 text-sm transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus has-[:focus-visible]:outline-offset-2 ${
                  mode === value ? 'bg-selected text-fg shadow-sm' : 'text-muted hover:text-fg'
                }`}
              >
                <input
                  type="radio"
                  name={`${id}-mode`}
                  value={value}
                  checked={mode === value}
                  onChange={() => setMode(value)}
                  className="sr-only"
                />
                {t.modes[value]}
              </label>
            ))}
          </fieldset>
          <button
            type="submit"
            aria-label={t.submit[mode]}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent motion-safe:transition-transform motion-safe:duration-150 motion-safe:hover:scale-[1.04] motion-safe:active:scale-[0.97]"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12 12 4M6 4h6v6" />
            </svg>
          </button>
        </div>
      </form>

      <p
        role="status"
        className="mt-3 min-h-6 px-1 text-center text-muted text-sm short:mt-2 short:min-h-5"
      >
        {status}
      </p>
      {offerSignIn && status ? (
        <p className="-mt-1 mb-2 text-center text-sm">
          <a href="/sign-in" className="text-accent-fg underline underline-offset-4">
            {t.signInToContinue}
          </a>
        </p>
      ) : null}

      <h2 id={`${id}-examples`} className="sr-only">
        {t.suggestionsLabel}
      </h2>
      <ul aria-labelledby={`${id}-examples`} className="mt-1 flex flex-wrap justify-center gap-2">
        {t.suggestions[mode].map((example) => (
          <li key={example}>
            <button
              type="button"
              onClick={() => fillExample(example)}
              className="min-h-11 rounded-full border border-line px-4 py-2 text-muted text-sm pointer-fine:min-h-9 pointer-fine:py-1.5 transition-colors duration-150 hover:border-line-strong hover:text-fg"
            >
              {example}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
