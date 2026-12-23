'use client';

import { type BlueprintView, HandoffSummary, HandoffView } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { type OptionChoice, useOption } from '../../lib/use-option';
import { Markdown } from './markdown';

const day = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });
const List = z.object({ handoffs: z.array(HandoffSummary) });
const field =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg';
const link =
  'inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm hover:bg-raised';

/** Approve an option into a versioned package; read its files and download them. */
export function BuildHandoff({
  projectId,
  view,
  choice: shared,
}: {
  projectId: string;
  view: BlueprintView;
  choice?: OptionChoice;
}) {
  const t = en.handoff;
  const base = `/v1/projects/${projectId}/handoffs`;
  // After the options are designed again (or ProofLab adds one), an earlier pick belongs to an
  // older design, which cannot be approved: useOption falls back to the first current option.
  const { option, choose } = useOption(view, shared);
  const choice = option?.id ?? '';
  const [versions, setVersions] = useState<HandoffSummary[]>([]);
  const [current, setCurrent] = useState<HandoffView | null>(null);
  const [file, setFile] = useState('DECISION_RECEIPT.md');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function open(id: string) {
    const result = await apiRequest(`${base}/${id}`, {}, HandoffView);
    if (result.ok) setCurrent(result.data);
  }

  useEffect(() => {
    void apiRequest(base, {}, List).then((result) => {
      if (!result.ok) return;
      setVersions(result.data.handoffs);
      const latest = result.data.handoffs[0];
      if (latest)
        void apiRequest(`${base}/${latest.id}`, {}, HandoffView).then(
          (r) => r.ok && setCurrent(r.data),
        );
    });
  }, [base]);

  async function approve() {
    setBusy(true);
    setStatus(t.approving);
    const result = await apiRequest(
      base,
      { method: 'POST', json: { architectureId: choice } },
      HandoffView,
    );
    setBusy(false);
    if (!result.ok) {
      setStatus(
        (result.code === 'quota_reached' ? serverMessage(result) : null) ??
          t.errors[result.code] ??
          t.errors.generic ??
          '',
      );
      return;
    }
    const { files: _files, ...summary } = result.data;
    setVersions((list) => [summary, ...list]);
    setCurrent(result.data);
    setStatus('');
  }

  const shown = current?.files.find((f) => f.path === file) ?? current?.files[0];
  const download = (format: 'zip' | 'json') =>
    `/api${base}/${current?.id}/download?format=${format}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 grow sm:max-w-sm">
          <label htmlFor="handoff-option" className="block text-sm">
            {t.choose}
          </label>
          <select
            id="handoff-option"
            value={choice}
            onChange={(e) => choose(e.target.value)}
            className={field}
          >
            {view.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void approve()}
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent disabled:opacity-60"
        >
          {t.approve}
        </button>
        <p role="status" className="text-muted text-sm">
          {status}
        </p>
      </div>

      {versions.length > 1 ? (
        <div className="max-w-sm">
          <label htmlFor="handoff-version" className="block text-sm">
            {t.versions}
          </label>
          <select
            id="handoff-version"
            value={current?.id ?? ''}
            onChange={(e) => void open(e.target.value)}
            className={field}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {t.versionLine(
                  v.version,
                  v.optionTitle,
                  v.approvedBy,
                  day.format(new Date(v.approvedAt)),
                )}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {current ? (
        <div className="space-y-4">
          <p className="font-medium">
            {t.versionLine(
              current.version,
              current.optionTitle,
              current.approvedBy,
              day.format(new Date(current.approvedAt)),
            )}
          </p>
          <div className="flex flex-wrap gap-3">
            <a href={download('zip')} download className={link}>
              {t.downloadZip}
            </a>
            <a href={download('json')} download className={link}>
              {t.downloadJson}
            </a>
            <a href={`/projects/${projectId}/handoff/${current.id}`} className={link}>
              {t.receipt}
            </a>
          </div>
          <div className="max-w-sm">
            <label htmlFor="handoff-file" className="block text-sm">
              {t.file}
            </label>
            <select
              id="handoff-file"
              value={shown?.path ?? ''}
              onChange={(e) => setFile(e.target.value)}
              className={field}
            >
              {current.files.map((f) => (
                <option key={f.path} value={f.path}>
                  {f.path}
                </option>
              ))}
            </select>
          </div>
          {shown ? (
            <article aria-label={shown.title} className="rounded-xl border border-line p-4 text-sm">
              {shown.path.endsWith('.json') || shown.path.endsWith('.mdc') ? (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                  {shown.content}
                </pre>
              ) : (
                <Markdown text={shown.content} />
              )}
            </article>
          ) : null}
        </div>
      ) : (
        <p className="text-muted text-sm">{t.none}</p>
      )}
    </div>
  );
}
