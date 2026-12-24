'use client';

import { useRef, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { useViewer } from '../viewer-provider';

/** The feedback form itself: a message, sent with the page it came from. */
export function FeedbackForm({ page, onDone }: { page: string; onDone: () => void }) {
  const t = en.feedback;
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    const result = await apiRequest('/v1/feedback', {
      method: 'POST',
      json: { message: message.trim(), page },
    });
    setBusy(false);
    if (result.ok) {
      setMessage('');
      setStatus(t.thanks);
    } else {
      setStatus(t.failed);
    }
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (message.trim()) void send();
      }}
    >
      <label htmlFor="feedback-message" className="field-label">
        {t.label}
      </label>
      <textarea
        id="feedback-message"
        rows={5}
        maxLength={4000}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        aria-describedby="feedback-help"
        className="field"
      />
      <p id="feedback-help" className="text-muted text-sm">
        {t.help}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !message.trim()} className="btn btn-primary">
          {t.send}
        </button>
        <button type="button" onClick={onDone} className="btn btn-plain">
          {t.cancel}
        </button>
      </div>
      <p role="status" className="text-sm">
        {status}
      </p>
    </form>
  );
}

/** A header button for signed-in people that opens the feedback form in a dialog. */
export function FeedbackButton() {
  const viewer = useViewer();
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState('/');
  if (viewer.status !== 'ready' || !viewer.viewer) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPage(window.location.pathname);
          dialog.current?.showModal();
        }}
        className="btn btn-quiet"
      >
        {en.feedback.open}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="feedback-title"
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-6 text-fg backdrop:bg-black/50"
      >
        <h2 id="feedback-title" className="mb-3 font-medium text-lg">
          {en.feedback.title}
        </h2>
        <FeedbackForm page={page} onDone={() => dialog.current?.close()} />
      </dialog>
    </>
  );
}
