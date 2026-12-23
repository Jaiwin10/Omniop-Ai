'use client';

import {
  ACCEPTED_SUGGESTION,
  type Expectation,
  type ProofResult,
  type ProofRun,
} from '@omniop/contracts';
import { useState } from 'react';
import { en } from '../../lib/i18n/en';
import { type AnswerFilter, casesFor, outcomeOf } from './compare';

const t = en.prooflab.runs;
const FILTERS: AnswerFilter[] = ['all', 'differ', 'review'];
const pill =
  'inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 aria-pressed:border-accent aria-pressed:font-medium';
const id = (c: { providerId: string; modelKey: string }) => `${c.providerId}/${c.modelKey}`;

function expectedText(expected: Expectation): string {
  switch (expected.kind) {
    case 'exact':
      return t.expected.exact(expected.value);
    case 'contains':
      return [
        expected.all.length > 0 ? t.expected.includes(expected.all.join(', ')) : '',
        expected.none.length > 0 ? t.expected.excludes(expected.none.join(', ')) : '',
      ]
        .filter(Boolean)
        .join(' ');
    case 'json':
      return t.expected.json(expected.required.join(', '));
    case 'review':
      return t.expected.review;
  }
}

/** Every example with what was expected and each model's answer, side by side. */
export function Answers({
  run,
  usd,
  onReview,
}: {
  run: ProofRun;
  usd: (amount: string) => string;
  onReview: (resultId: string, pass: boolean) => void;
}) {
  // The examples a filter found are kept while it is on, so marking an answer never makes the
  // example disappear from under the person.
  const [filter, setFilter] = useState<{ name: AnswerFilter; runId: string; ids: string[] }>();
  const finished = run.finishedAt !== null;
  const active = finished && filter?.runId === run.id ? filter : undefined;
  const shown = active ? run.cases.filter((c) => active.ids.includes(c.id)) : run.cases;
  const name = active?.name ?? 'all';

  return (
    <section aria-labelledby="prooflab-answers" className="space-y-3">
      <h4 id="prooflab-answers" className="font-medium">
        {t.answers}
      </h4>
      {finished && run.cases.length > 1 ? (
        <fieldset className="flex flex-wrap gap-2 text-sm">
          <legend className="sr-only">{t.filter.label}</legend>
          {FILTERS.map((f) => {
            const ids = casesFor(run, f);
            if (f !== 'all' && f !== name && ids.length === 0) return null;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={f === name}
                onClick={() =>
                  setFilter(ids.length > 0 ? { name: f, runId: run.id, ids } : undefined)
                }
                className={pill}
              >
                {t.filter[f](ids.length)}
              </button>
            );
          })}
        </fieldset>
      ) : null}
      <ol className="space-y-4">
        {shown.map((c) => {
          const n = run.cases.indexOf(c) + 1;
          const results = run.results.filter((r) => r.caseId === c.id);
          const correct = results.filter((r) => outcomeOf(r) === 'pass').length;
          return (
            <li key={c.id} className="space-y-3 rounded-xl border border-line p-4 text-sm">
              <div className="space-y-1">
                <div className="flex flex-wrap justify-between gap-x-4">
                  <h5 className="font-medium">{t.example(n)}</h5>
                  {finished && results.length > 1 ? (
                    <p className="text-muted">{t.correctOf(correct, results.length)}</p>
                  ) : null}
                </div>
                <p className="whitespace-pre-wrap break-words">{c.input}</p>
                <p className="whitespace-pre-wrap break-words text-muted">
                  {expectedText(c.expected)}
                </p>
              </div>
              <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3">
                {run.models.map((m) => {
                  const r = results.find((x) => id(x) === id(m));
                  return r ? (
                    <Answer
                      key={id(m)}
                      result={r}
                      model={m.displayName}
                      example={n}
                      finished={finished}
                      usd={usd}
                      onReview={onReview}
                    />
                  ) : null;
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Answer({
  result: r,
  model,
  example,
  finished,
  usd,
  onReview,
}: {
  result: ProofResult;
  model: string;
  example: number;
  finished: boolean;
  usd: (amount: string) => string;
  onReview: (resultId: string, pass: boolean) => void;
}) {
  const outcome = outcomeOf(r);
  if (r.status !== 'done') {
    return (
      <li className="space-y-2 rounded-lg border border-line p-3">
        <h6 className="break-words font-medium">{model}</h6>
        <p className="text-muted">
          {r.status === 'failed'
            ? t.failedCall(r.errorKind ?? 'unknown')
            : r.status === 'pending' && !finished
              ? t.waiting
              : t.skipped}
        </p>
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-line p-3">
      <h6 className="break-words font-medium">{model}</h6>
      <p>
        <span className="font-medium">
          {outcome === 'pass' ? <span aria-hidden="true">✓ </span> : null}
          {outcome === 'fail' ? <span aria-hidden="true">✕ </span> : null}
          {t.verdicts[outcome === 'pass' || outcome === 'fail' ? outcome : 'review']}
        </span>{' '}
        <span className="text-muted">
          {r.humanPass !== null && r.reason !== ACCEPTED_SUGGESTION
            ? t.markedByYou
            : outcome === 'review'
              ? ''
              : r.reason}
        </span>
      </p>
      {/* A reply is untrusted data: shown as text, never as markup or a link. */}
      {r.output ? (
        <pre className="whitespace-pre-wrap break-words font-sans">{r.output}</pre>
      ) : (
        <p className="text-muted">{t.emptyAnswer}</p>
      )}
      <p className="mt-auto text-muted">
        {r.latencyMs === null ? '' : `${(r.latencyMs / 1000).toFixed(1)} s · `}
        {usd(r.costUsd)}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={r.humanPass === true}
          aria-label={t.markFor(t.markCorrect, model, example)}
          onClick={() => onReview(r.id, true)}
          className={pill}
        >
          {t.markCorrect}
        </button>
        <button
          type="button"
          aria-pressed={r.humanPass === false}
          aria-label={t.markFor(t.markWrong, model, example)}
          onClick={() => onReview(r.id, false)}
          className={pill}
        >
          {t.markWrong}
        </button>
      </div>
    </li>
  );
}
