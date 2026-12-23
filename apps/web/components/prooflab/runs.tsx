'use client';

import {
  type Assumption,
  type BlueprintView,
  type ProofRun,
  ProofRunBrief,
  ProofRun as ProofRunSchema,
  type TaskSet,
} from '@omniop/contracts';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { formatUsd } from '../../lib/money';
import { FixWrongAnswers } from './advice';
import { AiMarks } from './ai-marks';
import { Answers } from './answers';
import { AtYourScale } from './at-scale';
import { TestHistory } from './history';
import { Scoreboard } from './scoreboard';
import { UseInPlan } from './use-in-plan';
import { verdictOf } from './verdict';

export type Candidate = { providerId: string; modelKey: string; displayName: string };
type Plan = { calls: number; worstCaseUsd: string; problems: string[] };
type Rerun = { caseIds?: string[]; models?: { providerId: string; modelKey: string }[] };

const RUNNABLE = new Set(['google', 'anthropic', 'openai']);
const count = new Intl.NumberFormat('en');
const RunList = z.object({ runs: z.array(ProofRunBrief) });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const button =
  'inline-flex min-h-11 items-center rounded-full px-5 font-medium disabled:opacity-60';
const id = (c: { providerId: string; modelKey: string }) => `${c.providerId}/${c.modelKey}`;
/** Tiny measured costs keep their significant digits ("USD 0.000048"). */
const usd = (amount: string) => {
  const value = Number(amount);
  return value > 0 && value < 0.01 ? `USD ${Number(value.toPrecision(2))}` : formatUsd(amount);
};

/** Choose models, confirm the cost, watch the run, and review its answers. */
export function RunPanel({
  projectId,
  candidates,
  keyProviders,
  part = 'all',
  onRun,
  onPlanChange,
  assumptions = [],
  savedSet = null,
  onSetChange,
}: {
  /** The saved examples: a run of fewer is a partial re-run, not a full comparison. */
  savedSet?: TaskSet | null;
  /** Called after a suggested instruction is saved. */
  onSetChange?: (set: TaskSet) => void;
  projectId: string;
  candidates: Candidate[];
  /** The plan's assumptions: its audience figures carry the verdict to a month. */
  assumptions?: Assumption[];
  keyProviders: string[];
  /** Which part to show: choosing and starting a run, its results, or both. */
  part?: 'setup' | 'results' | 'all';
  /** Called with the latest run (or null once there is none), and whether the person just started it. */
  onRun?: (run: ProofRun | null, started: boolean) => void;
  /** Called with the redesigned plan after a model is put in it (or taken out). */
  onPlanChange?: (view: BlueprintView) => void;
}) {
  const t = en.prooflab.runs;
  const base = `/v1/projects/${projectId}/prooflab/runs`;
  const [selected, setSelected] = useState<string[]>([]);
  const [limit, setLimit] = useState('1.00');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [run, setRun] = useState<ProofRun | null>(null);
  const [status, setStatus] = useState('');
  const [history, setHistory] = useState<ProofRunBrief[]>([]);
  const [runnable, setRunnable] = useState<Candidate[]>([]);
  const [added, setAdded] = useState<Candidate[]>([]);
  const shown = [...candidates, ...added.filter((a) => !candidates.some((c) => id(c) === id(a)))];

  const load = useCallback(
    async (runId: string) => {
      const result = await apiRequest(`${base}/${runId}`, {}, ProofRunSchema);
      if (!result.ok) return null;
      setRun(result.data);
      return result.data;
    },
    [base],
  );

  useEffect(() => {
    void apiRequest<{ models: Candidate[] }>('/v1/prooflab/models').then((result) => {
      if (result.ok) setRunnable(result.data.models);
    });
  }, []);

  useEffect(() => {
    void apiRequest<{ runs: { id: string }[] }>(base).then((result) => {
      const latest = result.ok ? result.data.runs[0] : undefined;
      if (!latest) {
        onRun?.(null, false);
        return;
      }
      void load(latest.id).then((last) => {
        if (!last) return;
        // Running again starts from the models the last run compared.
        const models = last.models.map(({ providerId, modelKey, displayName }) => ({
          providerId,
          modelKey,
          displayName,
        }));
        setAdded((current) => (current.length > 0 ? current : models));
        setSelected((current) => (current.length > 0 ? current : models.map(id).slice(0, 4)));
      });
    });
  }, [base, load, onRun]);

  // Tell the steps about the run as it changes; "started" only right after Run test.
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (!run) return;
    onRun?.(run, started);
    if (started) setStarted(false);
  }, [run, started, onRun]);

  // While a run is going, check on it every second.
  useEffect(() => {
    if (!run || run.finishedAt !== null) return;
    const timer = setTimeout(() => void load(run.id), 1000);
    return () => clearTimeout(timer);
  }, [run, load]);

  // What the run waiting for confirmation was asked with (a re-run names its examples and models).
  const [asked, setAsked] = useState<Rerun>({});
  async function start(confirm: boolean, rerun: Rerun = confirm ? asked : {}) {
    setStatus('');
    setAsked(rerun);
    const models = (
      rerun.models ??
      shown.filter((c) => selected.includes(id(c)) && keyProviders.includes(c.providerId))
    ).map(({ providerId, modelKey }) => ({ providerId, modelKey }));
    const result = await apiRequest(
      `${base}`,
      {
        method: 'POST',
        json: {
          models,
          spendLimitUsd: limit,
          confirm,
          ...(rerun.caseIds ? { caseIds: rerun.caseIds } : {}),
        },
      },
      ProofRunSchema,
    );
    if (result.ok) {
      setPlan(null);
      setStarted(true);
      setRun(result.data);
      return;
    }
    if (result.code === 'confirmation_required') {
      setPlan((result.body as { plan: Plan }).plan);
      return;
    }
    setStatus(
      (result.code === 'quota_reached' ? serverMessage(result) : null) ??
        t.errors[result.code] ??
        t.errors.generic ??
        '',
    );
  }

  async function review(resultId: string, humanPass: boolean, suggested = false) {
    if (!run) return false;
    const result = await apiRequest(
      `${base}/${run.id}/results/${resultId}`,
      { method: 'PATCH', json: { humanPass, ...(suggested ? { suggested } : {}) } },
      ProofRunSchema,
    );
    if (result.ok) setRun(result.data);
    return result.ok;
  }

  /** Accept AI suggestions one by one; the first that fails stops, and the rest stay suggested. */
  async function acceptMarks(marks: { resultId: string; pass: boolean }[]) {
    setStatus('');
    for (const mark of marks) {
      if (!(await review(mark.resultId, mark.pass, true))) {
        setStatus(t.errors.generic ?? '');
        return;
      }
    }
  }

  async function cancel() {
    if (!run) return;
    const result = await apiRequest(
      `${base}/${run.id}/cancel`,
      { method: 'POST', json: {} },
      ProofRunSchema,
    );
    if (result.ok) setRun(result.data);
  }

  // The list of tests follows each run as it starts, ends and is marked.
  const runId = run?.id;
  const scores = run?.finishedAt
    ? run.summary.map((s) => `${s.passed}/${s.needsReview}`).join(' ')
    : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: scores is why the list is read again
  useEffect(() => {
    if (!runId) return;
    let current = true;
    void apiRequest(base, {}, RunList).then((result) => {
      if (current && result.ok) setHistory(result.data.runs);
    });
    return () => {
      current = false;
    };
  }, [base, runId, scores]);
  const latest = history[0];
  const older = run && latest && latest.id !== run.id && history.some((r) => r.id === run.id);

  const running = run !== null && run.finishedAt === null;
  const done = run ? run.results.filter((r) => r.status !== 'pending').length : 0;

  const confirmBox = plan ? (
    <div
      role="alertdialog"
      aria-labelledby="prooflab-confirm"
      className="space-y-3 rounded-xl border border-line-strong p-4"
    >
      <p id="prooflab-confirm">
        {t.confirmText(count.format(plan.calls), formatUsd(plan.worstCaseUsd))}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void start(true)}
          className={`${button} bg-accent text-on-accent`}
        >
          {t.confirm}
        </button>
        <button
          type="button"
          onClick={() => setPlan(null)}
          className={`${button} border border-line-strong`}
        >
          {t.notNow}
        </button>
      </div>
    </div>
  ) : null;

  const setup = part !== 'results';
  const results = part !== 'setup';
  return (
    <div className="space-y-4">
      {setup ? (
        <>
          <h3 className="font-medium">{t.title}</h3>
          <fieldset className="space-y-1">
            <legend className="text-sm">{t.models}</legend>
            {shown.map((c) => {
              const runnable = RUNNABLE.has(c.providerId);
              const hasKey = keyProviders.includes(c.providerId);
              const disabled =
                !runnable || !hasKey || (!selected.includes(id(c)) && selected.length >= 4);
              const note = !runnable
                ? t.noAdapter
                : !hasKey
                  ? t.needsKey(en.prooflab.keys.providers[c.providerId] ?? c.providerId)
                  : '';
              return (
                <label key={id(c)} className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="size-5"
                    disabled={disabled}
                    checked={selected.includes(id(c))}
                    onChange={(e) =>
                      setSelected((current) =>
                        e.target.checked ? [...current, id(c)] : current.filter((x) => x !== id(c)),
                      )
                    }
                  />
                  <span>
                    {c.displayName} <span className="text-muted">· {c.providerId}</span>
                    {note ? <span className="block text-muted">{note}</span> : null}
                  </span>
                </label>
              );
            })}
          </fieldset>
          <div className="max-w-md">
            <label htmlFor="prooflab-add-model" className="block text-sm">
              {t.addModel}
            </label>
            <select
              id="prooflab-add-model"
              value=""
              onChange={(e) => {
                const pick = runnable.find((c) => id(c) === e.target.value);
                if (!pick) return;
                setAdded((current) => [...current.filter((c) => id(c) !== id(pick)), pick]);
                setSelected((current) =>
                  current.includes(id(pick)) || current.length >= 4
                    ? current
                    : [...current, id(pick)],
                );
              }}
              className="block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
            >
              <option value="">{t.addModelPlaceholder}</option>
              {keyProviders.map((provider) => {
                const choices = runnable.filter(
                  (c) => c.providerId === provider && !shown.some((s) => id(s) === id(c)),
                );
                if (choices.length === 0) return null;
                return (
                  <optgroup key={provider} label={en.prooflab.keys.providers[provider] ?? provider}>
                    {choices.map((c) => (
                      <option key={id(c)} value={id(c)}>
                        {c.displayName}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="prooflab-limit" className="block text-sm">
                {t.spendLimit}
              </label>
              <input
                id="prooflab-limit"
                inputMode="decimal"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                className="block min-h-11 w-32 rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg"
              />
            </div>
            <button
              type="button"
              disabled={running || selected.length === 0}
              onClick={() => void start(false)}
              className={`${button} bg-accent text-on-accent`}
            >
              {t.start}
            </button>
            {running ? (
              <button
                type="button"
                disabled={run?.status === 'cancelled'}
                onClick={() => void cancel()}
                className={`${button} border border-line-strong`}
              >
                {t.cancel}
              </button>
            ) : null}
          </div>
          {confirmBox}
        </>
      ) : null}
      {results ? (
        <>
          {part === 'results' ? <h3 className="font-medium">{t.resultsTitle}</h3> : null}
          <p role="status" className="text-sm">
            {status}
            {running && run
              ? run.status === 'cancelled'
                ? t.stopping
                : t.progress(done, run.results.length)
              : null}
            {run && !running ? `${t.ended[run.status] ?? ''} ${run.stopReason ?? ''}` : null}
          </p>
          {part === 'results' ? confirmBox : null}
          {part === 'results' && running ? (
            <button
              type="button"
              disabled={run?.status === 'cancelled'}
              onClick={() => void cancel()}
              className={`${button} border border-line-strong`}
            >
              {t.cancel}
            </button>
          ) : null}
          {run && !running ? (
            <TestHistory
              runs={history}
              shownId={run.id}
              onShow={(shownRun) => void load(shownRun)}
            />
          ) : null}
          {older ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <p>{t.history.older(day.format(new Date(run.createdAt)))}</p>
              <button
                type="button"
                onClick={() => void load(latest.id)}
                className={`${button} border border-line-strong`}
              >
                {t.history.back}
              </button>
            </div>
          ) : null}
          {run ? <Scoreboard run={run} usd={usd} /> : null}
          {run ? (
            <Results
              key={run.id}
              run={run}
              onReview={(resultId, pass) => void review(resultId, pass)}
              onAccept={acceptMarks}
              projectId={projectId}
              assumptions={assumptions}
              savedSet={savedSet}
              onRerun={(rerun) => void start(false, rerun)}
              {...(onSetChange ? { onSetChange } : {})}
              {...(onPlanChange ? { onPlanChange } : {})}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Results({
  run,
  onReview,
  onAccept,
  projectId,
  onPlanChange,
  assumptions,
  savedSet,
  onRerun,
  onSetChange,
}: {
  savedSet: TaskSet | null;
  onRerun: (rerun: Rerun) => void;
  onSetChange?: (set: TaskSet) => void;
  run: ProofRun;
  onReview: (resultId: string, pass: boolean) => void;
  onAccept: (marks: { resultId: string; pass: boolean }[]) => Promise<void>;
  projectId: string;
  assumptions: Assumption[];
  onPlanChange?: (view: BlueprintView) => void;
}) {
  const t = en.prooflab.runs;
  const verdict = verdictOf(run);
  // A run of only some of the saved examples (a re-run of wrong ones) is not a full comparison.
  const partial =
    savedSet !== null && run.finishedAt !== null && run.cases.length < savedSet.cases.length;
  const models = run.models.map(({ providerId, modelKey }) => ({ providerId, modelKey }));
  const adviser =
    verdict?.kind === 'best'
      ? verdict.best
      : (run.models[0] ?? { providerId: '', modelKey: '', displayName: '' });
  return (
    <div className="space-y-4">
      {verdict ? (
        <section
          aria-labelledby="prooflab-verdict"
          className="space-y-1 rounded-xl border border-line-strong p-4"
        >
          <h4 id="prooflab-verdict" className="font-medium">
            {t.verdict.title}
          </h4>
          {verdict.kind === 'review' ? <p>{t.verdict.review(verdict.count)}</p> : null}
          {verdict.kind === 'none' ? <p>{t.verdict.none}</p> : null}
          {verdict.kind === 'best' ? (
            <>
              <p>
                {t.verdict.best(
                  verdict.best.displayName,
                  verdict.best.passed,
                  verdict.best.cases,
                  usd(verdict.best.costPerSuccessUsd ?? '0'),
                )}
              </p>
              {verdict.cheaper ? (
                <p>
                  {t.verdict.cheaper(
                    verdict.cheaper.displayName,
                    verdict.cheaper.passed,
                    verdict.cheaper.cases,
                    usd(verdict.cheaper.costPerSuccessUsd ?? '0'),
                  )}
                </p>
              ) : null}
              <p className="text-muted text-sm">{t.verdict.small}</p>
              {partial ? null : (
                <>
                  <AtYourScale run={run} assumptions={assumptions} best={verdict.best} />
                  <UseInPlan
                    projectId={projectId}
                    runId={run.id}
                    model={verdict.best}
                    {...(onPlanChange ? { onPlanChange } : {})}
                  />
                </>
              )}
            </>
          ) : null}
          {partial && savedSet ? (
            <div className="space-y-2 border-line border-t pt-3">
              <p>{t.advice.partial(run.cases.length, savedSet.cases.length)}</p>
              <button
                type="button"
                onClick={() => onRerun({ models })}
                className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 font-medium"
              >
                {t.advice.runAll}
              </button>
            </div>
          ) : null}
        </section>
      ) : null}
      <AiMarks projectId={projectId} run={run} onAccept={onAccept} />
      {adviser.modelKey ? (
        <FixWrongAnswers
          projectId={projectId}
          run={run}
          adviser={adviser}
          saved={savedSet}
          onSaved={(set) => onSetChange?.(set)}
          onRerun={(caseIds) => onRerun({ caseIds, models })}
        />
      ) : null}
      <div className="overflow-x-auto">
        <table aria-label={t.summaryCaption} className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="border-line border-b text-left">
              <th scope="col" className="py-2 pr-2 font-medium">
                {t.columns.model}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.columns.passed}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.columns.latency}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.columns.tokens}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.columns.cost}
              </th>
              <th scope="col" className="px-2 py-2 font-medium">
                {t.columns.perSuccess}
              </th>
            </tr>
          </thead>
          <tbody>
            {run.summary.map((s) => (
              <tr key={id(s)} className="border-line border-b">
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  {s.displayName}
                </th>
                <td className="whitespace-nowrap px-2 py-2">{t.passedOf(s.passed, s.cases)}</td>
                <td className="whitespace-nowrap px-2 py-2">
                  {s.medianLatencyMs === null ? '—' : `${(s.medianLatencyMs / 1000).toFixed(1)} s`}
                </td>
                <td className="whitespace-nowrap px-2 py-2">
                  {count.format(s.inputTokens)} / {count.format(s.outputTokens)}
                </td>
                <td className="whitespace-nowrap px-2 py-2">{usd(s.costUsd)}</td>
                <td className="whitespace-nowrap px-2 py-2 font-medium">
                  {s.costPerSuccessUsd ? usd(s.costPerSuccessUsd) : t.nonePassed}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-1 text-muted text-sm">
        <li>{t.measured}</li>
        <li>{t.spent(usd(run.spentUsd), formatUsd(run.spendLimitUsd))}</li>
        {run.models.map((m) => (
          <li key={id(m)}>
            {m.displayName}: {t.catalog(m.inputPerM, m.outputPerM)}
          </li>
        ))}
      </ul>
      <Answers run={run} usd={usd} onReview={onReview} />
    </div>
  );
}
