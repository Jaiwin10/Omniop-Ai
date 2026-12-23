'use client';

import { ACCEPTED_SUGGESTION, JUDGE_MIN_MARKED, JudgeView, type ProofRun } from '@omniop/contracts';
import { useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';

const t = en.prooflab.runs.judge;
const button =
  'inline-flex min-h-11 items-center rounded-full px-5 font-medium disabled:opacity-60';
const id = (c: { providerId: string; modelKey: string }) => `${c.providerId}/${c.modelKey}`;
/** Below this the AI disagrees with the person too often to accept its marks in one go. */
const TRUSTED = 0.8;

/** Open-ended answers that came back: what the person marked themselves, and what is unmarked. */
export function openAnswers(run: ProofRun) {
  const open = run.results.filter(
    (r) =>
      r.status === 'done' &&
      r.output &&
      run.cases.find((c) => c.id === r.caseId)?.expected.kind === 'review',
  );
  return {
    own: open.filter((r) => r.humanPass !== null && r.reason !== ACCEPTED_SUGGESTION),
    unmarked: open.filter((r) => r.humanPass === null),
  };
}

/**
 * Suggested marks for open-ended answers. The person marks a few first, sees how often the AI
 * agrees with them, and only what they accept counts.
 */
export function AiMarks({
  projectId,
  run,
  onAccept,
}: {
  projectId: string;
  run: ProofRun;
  onAccept: (marks: { resultId: string; pass: boolean }[]) => Promise<void>;
}) {
  const fieldId = useId();
  const { own, unmarked } = openAnswers(run);
  const [criteria, setCriteria] = useState('');
  const [judge, setJudge] = useState(run.models[0] ? id(run.models[0]) : '');
  const [busy, setBusy] = useState<'asking' | 'accepting' | null>(null);
  const [view, setView] = useState<JudgeView | null>(null);
  const [status, setStatus] = useState('');
  const model = run.models.find((m) => id(m) === judge) ?? run.models[0];
  // Nothing to help with once every answer is marked, or when marking a few would finish the job.
  if (run.finishedAt === null || !model || unmarked.length === 0) return null;
  if (own.length + unmarked.length <= JUDGE_MIN_MARKED) return null;

  const provider = en.prooflab.keys.providers[model.providerId] ?? model.providerId;
  // An answer marked by hand since then no longer needs a suggestion.
  const left = (view?.suggestions ?? []).filter((s) => unmarked.some((r) => r.id === s.resultId));
  const trusted = view !== null && view.agreed / view.compared >= TRUSTED;

  async function ask() {
    if (!model) return;
    setBusy('asking');
    setStatus('');
    const result = await apiRequest(
      `/v1/projects/${projectId}/prooflab/runs/${run.id}/judge`,
      {
        method: 'POST',
        json: {
          providerId: model.providerId,
          modelKey: model.modelKey,
          criteria: criteria.trim(),
        },
      },
      JudgeView,
    );
    setBusy(null);
    if (!result.ok) {
      setStatus(t.errors[result.code] ?? t.errors.generic ?? '');
      return;
    }
    setView(result.data);
  }

  async function accept(marks: JudgeView['suggestions']) {
    setBusy('accepting');
    await onAccept(marks.map(({ resultId, pass }) => ({ resultId, pass })));
    setBusy(null);
  }

  return (
    <section
      aria-labelledby={`${fieldId}-title`}
      className="space-y-3 rounded-xl border border-line-strong p-4 text-sm"
    >
      <h4 id={`${fieldId}-title`} className="font-medium text-base">
        {t.title}
      </h4>
      {own.length < JUDGE_MIN_MARKED ? (
        <p>{t.markFirst(own.length, JUDGE_MIN_MARKED)}</p>
      ) : view && left.length > 0 ? (
        <>
          <p>
            <span className="font-medium">
              {t.agreed(view.displayName, view.agreed, view.compared)}
            </span>{' '}
            {trusted ? t.trusted : t.distrusted}
          </p>
          <ul className="space-y-2">
            {left.map((s) => {
              const r = unmarked.find((x) => x.id === s.resultId);
              const n = run.cases.findIndex((c) => c.id === r?.caseId) + 1;
              const name =
                run.models.find((m) => r && id(m) === id(r))?.displayName ?? r?.modelKey ?? '';
              return (
                <li key={s.resultId} className="space-y-2 rounded-lg border border-line p-3">
                  <p className="font-medium">{t.of(name, n)}</p>
                  {/* Model output is untrusted data: shown as text only. */}
                  <p className="line-clamp-4 whitespace-pre-wrap break-words text-muted">
                    {r?.output}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words">
                      <span className="font-medium">{s.pass ? t.pass : t.fail}</span> {s.why}
                    </p>
                    <button
                      type="button"
                      disabled={busy !== null}
                      aria-label={t.acceptFor(name, n)}
                      onClick={() => void accept([s])}
                      className={`${button} border border-line-strong`}
                    >
                      {t.accept}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-3">
            {trusted && left.length > 1 ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void accept(left)}
                className={`${button} bg-accent text-on-accent`}
              >
                {busy === 'accepting' ? t.accepting : t.acceptAll(left.length)}
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setView(null)}
              className={`${button} border border-line-strong`}
            >
              {t.discard}
            </button>
          </div>
          <p className="text-muted">{t.cost(view.costUsd)}</p>
        </>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (criteria.trim()) void ask();
          }}
        >
          <p>{t.ready(unmarked.length)}</p>
          <div>
            <label htmlFor={`${fieldId}-criteria`} className="block">
              {t.criteria}
            </label>
            <textarea
              id={`${fieldId}-criteria`}
              value={criteria}
              rows={2}
              maxLength={1000}
              placeholder={t.placeholder}
              onChange={(e) => setCriteria(e.target.value)}
              className="block w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
            />
          </div>
          {run.models.length > 1 ? (
            <div className="max-w-md">
              <label htmlFor={`${fieldId}-model`} className="block">
                {t.model}
              </label>
              <select
                id={`${fieldId}-model`}
                value={id(model)}
                onChange={(e) => setJudge(e.target.value)}
                className="block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
              >
                {run.models.map((m) => (
                  <option key={id(m)} value={id(m)}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <button
            type="submit"
            disabled={busy !== null || !criteria.trim()}
            className={`${button} bg-accent text-on-accent`}
          >
            {busy === 'asking' ? t.asking : t.ask}
          </button>
          <p className="text-muted">{t.how(model.displayName, provider)}</p>
        </form>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
