'use client';

import type { ProofRunBrief } from '@omniop/contracts';
import { en } from '../../lib/i18n/en';

const t = en.prooflab.runs.history;
const when = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** Every test so far, newest first, with what each model got right; any of them can be reopened. */
export function TestHistory({
  runs,
  shownId,
  onShow,
}: {
  runs: ProofRunBrief[];
  shownId: string;
  onShow: (runId: string) => void;
}) {
  if (runs.length < 2) return null;
  return (
    <details className="group rounded-xl border border-line p-4 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 font-medium">
        {t.title(runs.length)}
        <span aria-hidden="true" className="group-open:rotate-180">
          ▾
        </span>
      </summary>
      <p className="text-muted">{t.fair}</p>
      <ol className="mt-3 divide-y divide-line">
        {runs.map((r, i) => {
          const date = when.format(new Date(r.createdAt));
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {date} · {t.examples(r.cases)}
                  {i === 0 ? ` · ${t.latest}` : ''}
                  {r.status === 'done' ? '' : ` · ${t.ended[r.status]}`}
                </p>
                <ul>
                  {r.models.map((m) => (
                    <li key={`${m.providerId}/${m.modelKey}`} className="break-words text-muted">
                      {t.score(m.displayName, m.passed, r.cases, m.needsReview)}
                    </li>
                  ))}
                </ul>
              </div>
              {r.id === shownId ? (
                <p className="text-muted">{t.shown}</p>
              ) : (
                <button
                  type="button"
                  aria-label={t.openFor(date)}
                  onClick={() => onShow(r.id)}
                  className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium"
                >
                  {t.open}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
