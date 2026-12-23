'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

type Key = { providerId: string; label: string; createdAt: string; lastUsedAt: string | null };
const PROVIDERS = ['anthropic', 'openai', 'google'];
const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const input =
  'block w-full min-h-11 rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg focus-visible:border-focus';

/** The workspace's provider keys: added once, checked, then only their labels are ever shown. */
export function KeysPanel({ onChange }: { onChange: (providers: string[]) => void }) {
  const t = en.prooflab.keys;
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [canAdd, setCanAdd] = useState(true);
  const [provider, setProvider] = useState(PROVIDERS[0] ?? 'anthropic');
  const [secret, setSecret] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void apiRequest<{ keys: Key[]; canAdd: boolean }>('/v1/prooflab/keys').then((result) => {
      if (!result.ok) return;
      setKeys(result.data.keys);
      setCanAdd(result.data.canAdd);
    });
  }, []);
  useEffect(() => {
    if (keys) onChange(keys.map((k) => k.providerId));
  }, [keys, onChange]);

  async function save() {
    setBusy(true);
    setStatus(t.checking);
    // The key leaves the page as it is sent, whatever the answer: it is never kept in the browser.
    // Clearing it later would wipe the next key, typed while this one is being checked.
    const apiKey = secret;
    setSecret('');
    const result = await apiRequest<{ providerId: string; label: string }>(
      `/v1/prooflab/keys/${provider}`,
      { method: 'PUT', json: { apiKey } },
    );
    setBusy(false);
    if (!result.ok) {
      setStatus(t.errors[result.code] ?? t.errors.generic ?? '');
      return;
    }
    const added = { ...result.data, createdAt: new Date().toISOString(), lastUsedAt: null };
    setKeys((current) => [
      ...(current ?? []).filter((k) => k.providerId !== added.providerId),
      added,
    ]);
    setStatus(t.saved);
  }

  async function remove(providerId: string) {
    const result = await apiRequest(`/v1/prooflab/keys/${providerId}`, { method: 'DELETE' });
    if (result.ok) setKeys((current) => (current ?? []).filter((k) => k.providerId !== providerId));
  }

  if (!keys) return null;
  return (
    <div className="space-y-3">
      <h3 className="font-medium">{t.title}</h3>
      <p className="text-muted text-sm">{t.lede}</p>
      {keys.length === 0 ? <p className="text-sm">{t.none}</p> : null}
      <ul className="space-y-2">
        {keys.map((k) => (
          <li
            key={k.providerId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-4 py-2"
          >
            <span>
              <span className="font-medium">{k.label}</span>
              <span className="block text-muted text-sm">
                {t.added(day.format(new Date(k.createdAt)))} ·{' '}
                {k.lastUsedAt ? t.lastUsed(day.format(new Date(k.lastUsedAt))) : t.neverUsed}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void remove(k.providerId)}
              className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm hover:bg-raised"
            >
              {t.remove(k.label)}
            </button>
          </li>
        ))}
      </ul>
      {canAdd ? (
        <form
          className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (secret.trim()) void save();
          }}
        >
          <div>
            <label htmlFor="prooflab-provider" className="block text-sm">
              {t.provider}
            </label>
            <select
              id="prooflab-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className={input}
            >
              {PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {t.providers[p]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="prooflab-key" className="block text-sm">
              {t.key}
            </label>
            <input
              id="prooflab-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className={input}
            />
          </div>
          <button
            type="submit"
            disabled={busy || !secret.trim()}
            className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
          >
            {t.save}
          </button>
        </form>
      ) : (
        <p className="text-sm">{t.unavailable}</p>
      )}
      <p role="status" className="text-muted text-sm">
        {status}
      </p>
    </div>
  );
}
