'use client';

import { type SessionSummary, SessionsResponse } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
const when = (iso: string) => dateFormat.format(new Date(iso));

/** Every place the person is signed in, with a way to sign out one or all of the others. */
export function SessionsList() {
  const t = en.account.sessions;
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    void apiRequest('/v1/me/sessions', {}, SessionsResponse).then((result) => {
      if (!live) return;
      if (result.ok) setSessions(result.data.sessions);
      else setLoadFailed(true);
    });
    return () => {
      live = false;
    };
  }, []);

  async function signOutOne(id: string) {
    setBusy(id);
    setFailed(false);
    setNotice(null);
    const result = await apiRequest(`/v1/me/sessions/${id}`, { method: 'DELETE' });
    setBusy(null);
    // Already ended elsewhere counts as done.
    if (result.ok || result.status === 404) {
      setSessions((current) => current?.filter((session) => session.id !== id) ?? null);
    } else setFailed(true);
  }

  async function signOutOthers() {
    setBusy('others');
    setFailed(false);
    setNotice(null);
    // The sign-in library's own endpoint (ADR on Slice 12's security decisions).
    const result = await apiRequest('/v1/auth/revoke-other-sessions', { method: 'POST', json: {} });
    setBusy(null);
    if (!result.ok) {
      setFailed(true);
      return;
    }
    setSessions((current) => current?.filter((session) => session.current) ?? null);
    setNotice(t.done);
  }

  if (loadFailed) {
    return (
      <p role="alert" className="text-danger-fg text-sm">
        {t.loadFailed}
      </p>
    );
  }
  if (!sessions) return <p className="text-muted text-sm">{t.loading}</p>;

  const others = sessions.filter((session) => !session.current);
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line">
        {sessions.map((session) => {
          const device = session.device ?? t.unknownDevice;
          return (
            <li key={session.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-medium text-fg">
                  {device}
                  {session.current ? (
                    <span className="ml-2 rounded-full border border-line-strong px-2 py-0.5 text-muted text-xs">
                      {t.thisDevice}
                    </span>
                  ) : null}
                </p>
                <p className="text-muted text-sm">
                  {t.signedIn} {when(session.signedInAt)} · {t.lastActive}{' '}
                  {when(session.lastActiveAt)}
                </p>
              </div>
              {session.current ? null : (
                <button
                  type="button"
                  aria-label={t.signOutLabel(device)}
                  disabled={busy !== null}
                  onClick={() => void signOutOne(session.id)}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line-strong px-4 font-medium text-fg text-sm hover:bg-raised disabled:opacity-50"
                >
                  {busy === session.id ? t.signingOut : t.signOut}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 0 ? (
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void signOutOthers()}
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium text-fg hover:bg-raised disabled:opacity-50"
        >
          {busy === 'others' ? t.signingOut : t.signOutOthers}
        </button>
      ) : (
        <p className="text-muted text-sm">{t.onlyThis}</p>
      )}
      <div aria-live="polite">{notice ? <p className="text-sm">{notice}</p> : null}</div>
      {failed ? (
        <p role="alert" className="text-danger-fg text-sm">
          {t.failed}
        </p>
      ) : null}
    </div>
  );
}
