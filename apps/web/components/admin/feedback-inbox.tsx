'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

type Note = {
  id: string;
  email: string;
  message: string;
  page: string | null;
  createdAt: string;
  handledAt: string | null;
};
const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

/** What people sent: shown as plain text, newest first, each markable as handled. */
export function FeedbackInbox() {
  const t = en.admin.feedback;
  const [notes, setNotes] = useState<Note[] | null>(null);

  useEffect(() => {
    void apiRequest<{ feedback: Note[] }>('/v1/admin/feedback').then((r) =>
      setNotes(r.ok ? r.data.feedback : []),
    );
  }, []);

  async function handled(id: string) {
    const result = await apiRequest(`/v1/admin/feedback/${id}/handled`, {
      method: 'POST',
      json: {},
    });
    if (result.ok)
      setNotes((list) =>
        (list ?? []).map((n) => (n.id === id ? { ...n, handledAt: new Date().toISOString() } : n)),
      );
  }

  if (!notes) return null;
  if (notes.length === 0) return <p className="text-muted text-sm">{t.none}</p>;
  return (
    <ul className="space-y-3">
      {notes.map((n) => (
        <li key={n.id} className="space-y-2 rounded-xl border border-line p-4 text-sm">
          <p className="text-muted">
            {t.from(n.email, n.page ?? '—', when.format(new Date(n.createdAt)))}
          </p>
          <p className="whitespace-pre-wrap break-words">{n.message}</p>
          {n.handledAt ? (
            <p className="text-muted">{t.handled}</p>
          ) : (
            <button
              type="button"
              onClick={() => void handled(n.id)}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 hover:bg-raised"
            >
              {t.markHandled}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
