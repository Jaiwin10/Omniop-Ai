'use client';

import { type AccessKeySummary, AccessKeysResponse, CreatedAccessKey } from '@omniop/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const when = (iso: string) => dateFormat.format(new Date(iso));

/** The ways to connect a coding tool, filled in with this site's address and the new key. */
export function setupFor(origin: string, key: string) {
  const url = `${origin}/api/v1/mcp`;
  return {
    url,
    claudeCode: `claude mcp add --transport http --scope user omniop ${url} --header "Authorization: Bearer ${key}"`,
    cursor: JSON.stringify(
      { mcpServers: { omniop: { url, headers: { Authorization: `Bearer ${key}` } } } },
      null,
      2,
    ),
  };
}

function CopyBlock({ label, text }: { label: string; text: string }) {
  const t = en.account.codingTools;
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <p className="mb-1 text-muted text-sm">{label}</p>
      <div className="flex items-start gap-2">
        <pre className="min-w-0 flex-1 overflow-x-auto whitespace-pre rounded-xl border border-line bg-canvas p-3 font-mono text-xs">
          {text}
        </pre>
        <button
          type="button"
          aria-label={`${t.copy}: ${label}`}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
          className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line-strong px-4 font-medium text-fg text-sm hover:bg-raised"
        >
          {copied ? t.copied : t.copy}
        </button>
      </div>
    </div>
  );
}

/** Personal access keys for coding tools, and how to connect one. */
export function CodingTools() {
  const t = en.account.codingTools;
  const [keys, setKeys] = useState<AccessKeySummary[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [name, setName] = useState<string>(t.defaultName);
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ key: string; origin: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void apiRequest('/v1/me/access-keys', {}, AccessKeysResponse).then((result) => {
      if (!live) return;
      if (result.ok) setKeys(result.data.keys);
      else setLoadFailed(true);
    });
    return () => {
      live = false;
    };
  }, []);

  async function make(event: FormEvent) {
    event.preventDefault();
    setBusy('make');
    setError(null);
    const result = await apiRequest(
      '/v1/me/access-keys',
      { method: 'POST', json: { name } },
      CreatedAccessKey,
    );
    setBusy(null);
    if (!result.ok) {
      setError(serverMessage(result) ?? t.failed);
      return;
    }
    setKeys((current) => [...(current ?? []), result.data.accessKey]);
    setFresh({ key: result.data.key, origin: window.location.origin });
  }

  async function revoke(id: string) {
    setBusy(id);
    setError(null);
    const result = await apiRequest(`/v1/me/access-keys/${id}`, { method: 'DELETE' });
    setBusy(null);
    // Already revoked elsewhere counts as done.
    if (result.ok || result.status === 404) {
      setKeys((current) => current?.filter((key) => key.id !== id) ?? null);
    } else setError(t.failed);
  }

  if (loadFailed) {
    return (
      <p role="alert" className="text-danger-fg text-sm">
        {t.loadFailed}
      </p>
    );
  }
  if (!keys) return <p className="text-muted text-sm">{t.loading}</p>;

  const setup = fresh ? setupFor(fresh.origin, fresh.key) : null;
  return (
    <div className="space-y-4">
      {fresh && setup ? (
        <div className="space-y-4 rounded-xl border border-line-strong bg-raised p-4">
          <p role="status" className="font-medium text-sm">
            {t.showOnce}
          </p>
          <CopyBlock label={t.claudeCode} text={setup.claudeCode} />
          <CopyBlock label={t.cursor} text={setup.cursor} />
          <CopyBlock label={t.other} text={`${setup.url}\n${fresh.key}`} />
          <p className="text-muted text-sm">{t.tryIt}</p>
          <button
            type="button"
            onClick={() => setFresh(null)}
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium text-fg hover:bg-raised"
          >
            {t.done}
          </button>
        </div>
      ) : null}

      {keys.length ? (
        <ul className="divide-y divide-line">
          {keys.map((key) => (
            <li key={key.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="font-medium text-fg">
                  {key.name} <span className="font-mono text-muted text-xs">{key.hint}…</span>
                </p>
                <p className="text-muted text-sm">
                  {t.made} {when(key.createdAt)} ·{' '}
                  {key.lastUsedAt ? `${t.lastUsed} ${when(key.lastUsedAt)}` : t.neverUsed}
                </p>
              </div>
              <button
                type="button"
                aria-label={t.revokeLabel(key.name)}
                disabled={busy !== null}
                onClick={() => void revoke(key.id)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-line-strong px-4 font-medium text-fg text-sm hover:bg-raised disabled:opacity-50"
              >
                {busy === key.id ? t.revoking : t.revoke}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted text-sm">{t.none}</p>
      )}

      <form onSubmit={(event) => void make(event)} className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="text-muted">{t.nameLabel}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            required
            className="block min-h-11 w-full rounded-xl border border-line-strong bg-canvas px-4 text-fg focus-visible:border-focus"
          />
        </label>
        <button
          type="submit"
          disabled={busy !== null || !name.trim()}
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-50"
        >
          {busy === 'make' ? t.making : t.make}
        </button>
      </form>
      {error ? (
        <p role="alert" className="text-danger-fg text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
