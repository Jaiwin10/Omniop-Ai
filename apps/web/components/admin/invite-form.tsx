'use client';

import { InviteCreated, normalizeEmail } from '@omniop/contracts';
import { type FormEvent, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

type Outcome = { kind: 'sent' } | { kind: 'not-sent'; link: string } | { kind: 'failed' };

/** Invites an address. When no email could be sent, shows the sign-in link to pass on by hand. */
export function InviteForm({ onInvited }: { onInvited: () => void }) {
  const t = en.admin.invite;
  const id = useId();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setOutcome(null);
    const result = await apiRequest(
      '/v1/admin/invites',
      { method: 'POST', json: { email: normalizeEmail(email) } },
      InviteCreated,
    );
    setBusy(false);
    if (!result.ok) {
      setOutcome({ kind: 'failed' });
      return;
    }
    const link = `${window.location.origin}/sign-in?email=${encodeURIComponent(result.data.email)}`;
    setOutcome(result.data.emailSent ? { kind: 'sent' } : { kind: 'not-sent', link });
    setEmail('');
    onInvited();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label htmlFor={`${id}-email`} className="block font-medium text-sm">
        {t.emailLabel}
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id={`${id}-email`}
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-4 text-fg focus-visible:border-focus"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
        >
          {busy ? t.sending : t.submit}
        </button>
      </div>
      <div aria-live="polite" className="text-sm">
        {outcome?.kind === 'sent' ? <p className="text-muted">{t.sent}</p> : null}
        {outcome?.kind === 'not-sent' ? (
          <div className="space-y-1">
            <p className="text-muted">{t.notSent}</p>
            <p className="break-all font-mono text-fg">{outcome.link}</p>
          </div>
        ) : null}
        {outcome?.kind === 'failed' ? <p className="text-danger-fg">{t.failed}</p> : null}
      </div>
    </form>
  );
}
