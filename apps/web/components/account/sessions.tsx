'use client';

import { useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

/** Ends every session except this one (a lost phone, a shared computer). */
export function OtherSessions() {
  const t = en.account.sessions;
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function signOutOthers() {
    setBusy(true);
    const result = await apiRequest('/v1/auth/revoke-other-sessions', { method: 'POST', json: {} });
    setBusy(false);
    setStatus(result.ok ? t.done : t.failed);
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => void signOutOthers()}
        className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium text-fg hover:bg-raised disabled:opacity-60"
      >
        {t.signOutOthers}
      </button>
      <p role="status" className="text-muted text-sm">
        {status}
      </p>
    </div>
  );
}
