'use client';

import { type FormEvent, useId, useState } from 'react';
import { apiRequest } from '../../../lib/api';
import { en } from '../../../lib/i18n/en';

const isHttps = (text: string) => {
  try {
    return new URL(text).protocol === 'https:';
  } catch {
    return false;
  }
};

const input =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-4 text-fg focus-visible:border-focus';

/** Settles a disagreement with a value an admin checked on the provider's official page. */
const keypad = (field: string) =>
  field.endsWith('_price') ? 'decimal' : field === 'status' ? 'text' : 'numeric';

export function ResolveForm(props: { disputeId: string; field: string; onResolved: () => void }) {
  const t = en.registry.resolve;
  const id = useId();
  const [value, setValue] = useState('');
  const [evidence, setEvidence] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const evidenceOk = isHttps(evidence.trim());
  const ready = value.trim() !== '' && evidenceOk && !busy;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    const result = await apiRequest(`/v1/admin/registry/disputes/${props.disputeId}/resolve`, {
      method: 'POST',
      json: {
        value: value.trim(),
        evidenceUrl: evidence.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
    });
    setBusy(false);
    if (result.ok) {
      props.onResolved();
      return;
    }
    const known = t.errors as Record<string, string>;
    setError(known[result.code] ?? t.errors.generic);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor={`${id}-value`} className="block font-medium text-sm">
            {t.value}
          </label>
          <input
            id={`${id}-value`}
            inputMode={keypad(props.field)}
            autoComplete="off"
            maxLength={100}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className={input}
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${id}-evidence`} className="block font-medium text-sm">
            {t.evidence}
          </label>
          <input
            id={`${id}-evidence`}
            type="url"
            inputMode="url"
            autoComplete="off"
            maxLength={2000}
            placeholder="https://"
            aria-describedby={`${id}-evidence-hint`}
            aria-invalid={evidence.trim() !== '' && !evidenceOk}
            value={evidence}
            onChange={(event) => setEvidence(event.target.value)}
            className={input}
          />
          <p id={`${id}-evidence-hint`} className="min-h-5 text-muted text-sm">
            {evidence.trim() !== '' && !evidenceOk ? t.httpsOnly : ''}
          </p>
        </div>
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-note`} className="block font-medium text-sm">
          {t.note}
        </label>
        <input
          id={`${id}-note`}
          autoComplete="off"
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className={input}
        />
      </div>
      <button
        type="submit"
        disabled={!ready}
        className="inline-flex min-h-11 items-center justify-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
      >
        {busy ? t.saving : t.submit}
      </button>
      {error ? (
        <p role="alert" className="text-danger-fg text-sm">
          {error}
        </p>
      ) : null}
    </form>
  );
}
