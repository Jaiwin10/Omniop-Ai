'use client';

import { normalizeEmail } from '@omniop/contracts';
import { type FormEvent, useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { WELCOME_DRAFT_KEY } from '../../lib/draft';
import { en } from '../../lib/i18n/en';
import { writeStorage } from '../../lib/storage';

/** Permanent deletion: the person types their email, and the session must be recent. */
export function DeleteAccount({ email }: { email: string }) {
  const t = en.account.delete;
  const id = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<'not_fresh' | 'failed' | null>(null);
  const matches = normalizeEmail(typed) === normalizeEmail(email);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!matches) return;
    setBusy(true);
    setProblem(null);
    const result = await apiRequest('/v1/me', { method: 'DELETE', json: { confirmEmail: typed } });
    if (result.ok) {
      writeStorage(WELCOME_DRAFT_KEY, '');
      window.location.assign('/');
      return;
    }
    setBusy(false);
    setProblem(result.code === 'session_not_fresh' ? 'not_fresh' : 'failed');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <label htmlFor={`${id}-email`} className="field-label">
        {t.typeEmail}
      </label>
      <input
        id={`${id}-email`}
        type="email"
        autoComplete="off"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        className="field"
      />
      <button type="submit" disabled={!matches || busy} className="btn btn-danger">
        {busy ? t.deleting : t.confirm}
      </button>
      {problem === 'not_fresh' ? (
        <div role="alert" className="space-y-1 text-sm">
          <p>{t.notFresh}</p>
          <a
            href="/sign-in?next=/account&reauth=1"
            className="link inline-flex min-h-11 items-center"
          >
            {t.signInAgain}
          </a>
        </div>
      ) : null}
      {problem === 'failed' ? (
        <p role="alert" className="text-danger-fg text-sm">
          {t.failed}
        </p>
      ) : null}
    </form>
  );
}
