'use client';

import { normalizeEmail } from '@omniop/contracts';
import { type FormEvent, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

const field =
  'block w-full rounded-xl border border-line-strong bg-surface px-4 text-fg placeholder:text-faint focus-visible:border-focus';

export function WaitlistForm({ initialEmail }: { initialEmail: string }) {
  const t = en.waitlist;
  const id = useId();
  const [email, setEmail] = useState(initialEmail);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const trimmed = note.trim();
    const result = await apiRequest('/v1/waitlist', {
      method: 'POST',
      json: { email: normalizeEmail(email), ...(trimmed ? { note: trimmed } : {}) },
    });
    setBusy(false);
    if (result.ok) {
      setDone(true);
      return;
    }
    setError(
      result.status === 400
        ? t.errors.invalid
        : result.status === 429
          ? t.errors.rate_limited
          : t.errors.generic,
    );
  }

  if (done) {
    return (
      <p role="status" className="rounded-2xl border border-line bg-surface p-5 text-fg">
        {t.success}
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor={`${id}-email`} className="block font-medium text-sm">
          {t.emailLabel}
        </label>
        <input
          id={`${id}-email`}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className={`${field} min-h-11`}
        />
      </div>
      <div className="space-y-2">
        <label htmlFor={`${id}-note`} className="block font-medium text-sm">
          {t.noteLabel}
        </label>
        <textarea
          id={`${id}-note`}
          rows={3}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={`${field} resize-y py-3`}
        />
      </div>
      {error ? (
        <p role="alert" className="text-danger-fg text-sm">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="flex min-h-11 w-full items-center justify-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
      >
        {busy ? t.submitting : t.submit}
      </button>
      <p className="text-muted text-sm">{t.notice}</p>
    </form>
  );
}
