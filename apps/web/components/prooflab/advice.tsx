'use client';

import { AdviceView, type ProofRun, TaskSet } from '@omniop/contracts';
import { useId, useState } from 'react';
import { z } from 'zod';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { outcomeOf } from './compare';

const t = en.prooflab.runs.advice;
const button =
  'inline-flex min-h-11 items-center rounded-full px-5 font-medium disabled:opacity-60';

/** The examples where at least one model's answer was wrong. */
export function wrongCases(run: ProofRun): string[] {
  return run.cases
    .filter((c) => run.results.some((r) => r.caseId === c.id && outcomeOf(r) === 'fail'))
    .map((c) => c.id);
}

/**
 * Help after wrong answers: a model the person ran suggests a clearer instruction (on their own
 * key), they edit it, and saving re-runs only the examples that went wrong.
 */
export function FixWrongAnswers({
  projectId,
  run,
  adviser,
  saved,
  onSaved,
  onRerun,
}: {
  projectId: string;
  run: ProofRun;
  /** The model asked for advice: the run's best, or its first. */
  adviser: { providerId: string; modelKey: string; displayName: string };
  saved: TaskSet | null;
  onSaved: (set: TaskSet) => void;
  onRerun: (caseIds: string[]) => void;
}) {
  const fieldId = useId();
  const wrong = wrongCases(run);
  const [busy, setBusy] = useState<'asking' | 'saving' | null>(null);
  const [advice, setAdvice] = useState<AdviceView | null>(null);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  if (wrong.length === 0 || run.finishedAt === null) return null;
  const provider = en.prooflab.keys.providers[adviser.providerId] ?? adviser.providerId;

  async function ask() {
    setBusy('asking');
    setStatus('');
    const result = await apiRequest(
      `/v1/projects/${projectId}/prooflab/runs/${run.id}/advice`,
      { method: 'POST', json: { providerId: adviser.providerId, modelKey: adviser.modelKey } },
      AdviceView,
    );
    setBusy(null);
    if (!result.ok) {
      setStatus(t.errors[result.code] ?? t.errors.generic ?? '');
      return;
    }
    setAdvice(result.data);
    setDraft(result.data.instructions);
  }

  async function saveAndRerun() {
    if (!saved) return;
    setBusy('saving');
    setStatus('');
    const result = await apiRequest(
      `/v1/projects/${projectId}/prooflab/set`,
      { method: 'PUT', json: { ...saved, instructions: draft.trim() } },
      z.object({ taskSet: TaskSet }),
    );
    setBusy(null);
    if (!result.ok) {
      setStatus(t.errors.generic ?? '');
      return;
    }
    onSaved(result.data.taskSet);
    setAdvice(null);
    onRerun(wrong);
  }

  return (
    <section
      aria-labelledby={`${fieldId}-title`}
      className="space-y-3 rounded-xl border border-line-strong p-4 text-sm"
    >
      <h4 id={`${fieldId}-title`} className="font-medium text-base">
        {t.title}
      </h4>
      <p>{t.lede(wrong.length, run.cases.length)}</p>
      {advice ? (
        <div className="space-y-3">
          <p>
            <span className="font-medium">{t.from(advice.displayName)}</span> {advice.why}
          </p>
          <div>
            <label htmlFor={fieldId} className="block">
              {t.field}
            </label>
            <textarea
              id={fieldId}
              value={draft}
              maxLength={4000}
              rows={6}
              onChange={(e) => setDraft(e.target.value)}
              className="block w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
            />
          </div>
          <p className="text-muted">{t.cost(advice.costUsd, advice.shown)}</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy !== null || draft.trim().length === 0 || !saved}
              onClick={() => void saveAndRerun()}
              className={`${button} bg-accent text-on-accent`}
            >
              {busy === 'saving' ? t.saving : t.save(wrong.length)}
            </button>
            <button
              type="button"
              onClick={() => setAdvice(null)}
              className={`${button} border border-line-strong`}
            >
              {t.discard}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void ask()}
              className={`${button} bg-accent text-on-accent`}
            >
              {busy === 'asking' ? t.asking : t.ask}
            </button>
            <button
              type="button"
              onClick={() => onRerun(wrong)}
              className={`${button} border border-line-strong`}
            >
              {t.rerun(wrong.length)}
            </button>
          </div>
          <p className="text-muted">{t.how(adviser.displayName, provider)}</p>
        </>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
