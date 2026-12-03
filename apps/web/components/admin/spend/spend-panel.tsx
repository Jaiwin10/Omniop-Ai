'use client';

import { PauseRequest, SpendSummary } from '@omniop/contracts';
import { useCallback, useEffect, useId, useState } from 'react';
import { apiRequest } from '../../../lib/api';
import { en } from '../../../lib/i18n/en';
import { formatUsd } from '../../../lib/money';

/** This month's AI spend against the cap, by model, and the switch that pauses all AI. */
export function SpendPanel() {
  const t = en.admin.spend;
  const id = useId();
  const [summary, setSummary] = useState<SpendSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await apiRequest('/v1/admin/ai/spend', {}, SpendSummary);
    if (result.ok) setSummary(result.data);
    else setError(t.loadFailed);
  }, [t.loadFailed]);

  useEffect(() => {
    void load();
  }, [load]);

  async function togglePause() {
    if (!summary) return;
    const next = !summary.paused;
    if (next && !window.confirm(t.confirmPause)) return;
    setBusy(true);
    setError(null);
    const result = await apiRequest(
      '/v1/admin/ai/pause',
      { method: 'PUT', json: { paused: next } },
      PauseRequest,
    );
    setBusy(false);
    if (!result.ok) {
      setError(t.failed);
      return;
    }
    setSummary({ ...summary, paused: result.data.paused });
  }

  if (!summary) {
    return error ? (
      <p role="alert" className="text-danger-fg text-sm">
        {error}
      </p>
    ) : null;
  }
  const used = Number(summary.spentUsd) + Number(summary.reservedUsd);
  const cap = Number(summary.capUsd);

  return (
    <div className="space-y-5">
      <p className="max-w-prose text-muted text-sm">{t.lede}</p>
      <div className="space-y-2">
        <p className="font-medium tabular-nums">
          {t.used(formatUsd(String(used)), formatUsd(summary.capUsd))}
        </p>
        <meter
          aria-label={t.meter}
          min={0}
          max={cap}
          value={used}
          className="block h-2 w-full accent-accent"
        />
        {Number(summary.reservedUsd) > 0 ? (
          <p className="text-muted text-sm">{t.reserved(formatUsd(summary.reservedUsd))}</p>
        ) : null}
      </div>
      <div>
        <h3 className="mb-2 font-medium text-sm">{t.byModel}</h3>
        {summary.byModel.length === 0 ? (
          <p className="text-muted text-sm">{t.none}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {summary.byModel.map((row) => (
              <li key={row.model} className="flex flex-wrap justify-between gap-x-4">
                <span className="break-all font-mono">{row.model}</span>
                <span className="flex gap-3 text-muted tabular-nums">
                  <span>{formatUsd(row.usd)}</span>
                  <span>{t.calls(row.calls)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex items-start justify-between gap-6 border-line border-t pt-4">
        <div>
          <p id={`${id}-pause`} className="font-medium">
            {t.pause}
          </p>
          <p id={`${id}-pause-help`} className="mt-1 text-muted text-sm">
            {summary.paused ? t.pausedNote : t.pauseHelp}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={summary.paused}
          aria-labelledby={`${id}-pause`}
          aria-describedby={`${id}-pause-help`}
          disabled={busy}
          onClick={() => void togglePause()}
          className="grid h-11 w-16 shrink-0 place-items-center rounded-full disabled:opacity-70"
        >
          <span
            aria-hidden="true"
            className={`relative block h-7 w-12 rounded-full border transition-colors duration-150 ${
              summary.paused ? 'border-accent bg-accent' : 'border-line-strong bg-raised'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 block h-5 w-5 rounded-full transition-transform duration-150 ${
                summary.paused ? 'translate-x-5 bg-on-accent' : 'bg-muted'
              }`}
            />
          </span>
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-danger-fg text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
