'use client';

import type { BlueprintView, ProofRun, TaskSet } from '@omniop/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { CasesEditor } from './cases';
import { KeysPanel } from './keys';
import { type Candidate, RunPanel } from './runs';

type Step = 0 | 1 | 2 | 3;
const STEPS: Step[] = [0, 1, 2, 3];
const LAST: Step = 3;
const nav =
  'inline-flex min-h-11 items-center rounded-full px-5 text-sm disabled:cursor-not-allowed disabled:opacity-50';

/**
 * ProofLab as four guided steps: a key, examples, models, results. One step shows at a time,
 * each opening once the one before is done; every panel stays mounted (hidden), so nothing
 * typed is lost between steps. Returning to a project opens where the person left off, and
 * saving a key, saving examples or starting a run moves on by itself.
 */
export function ProofLab({ projectId, view }: { projectId: string; view: BlueprintView }) {
  const t = en.prooflab.steps;
  const [keys, setKeys] = useState<string[] | null>(null);
  const [examples, setExamples] = useState<TaskSet | null | undefined>(undefined);
  const [run, setRun] = useState<ProofRun | null | undefined>(undefined);
  const [step, setStep] = useState<Step | null>(null);
  const heading = useRef<HTMLSpanElement>(null);
  // Focus follows the step only after the person moves, never on the first load.
  const moved = useRef(false);

  const candidates = useMemo(() => {
    const seen = new Map<string, Candidate>();
    for (const option of view.options) {
      for (const choice of option.choices) {
        if (!choice.model) continue;
        const { providerId, modelKey, displayName } = choice.model;
        seen.set(`${providerId}/${modelKey}`, { providerId, modelKey, displayName });
      }
    }
    return [...seen.values()];
  }, [view]);

  const done: Record<Step, boolean> = {
    0: (keys?.length ?? 0) > 0,
    1: Boolean(examples),
    2: Boolean(run),
    3: Boolean(run?.finishedAt),
  };
  const reachable = (s: Step) => STEPS.filter((p) => p < s).every((p) => done[p]);

  const go = useCallback((next: Step) => {
    moved.current = true;
    setStep(next);
  }, []);
  /** Moves on only if the person is still on the step that just finished. */
  const advanceFrom = useCallback((from: Step) => {
    setStep((s) => {
      if (s !== from) return s;
      moved.current = true;
      return (from + 1) as Step;
    });
  }, []);

  // Once everything has loaded, start where the person left off.
  useEffect(() => {
    if (step !== null || keys === null || examples === undefined || run === undefined) return;
    setStep(run ? 3 : keys.length === 0 ? 0 : !examples ? 1 : 2);
  }, [step, keys, examples, run]);

  useEffect(() => {
    if (step !== null && moved.current) heading.current?.focus();
  }, [step]);

  const previousKeys = useRef<number | null>(null);
  const onKeys = useCallback(
    (providers: string[]) => {
      // The first key saved moves the person on to examples.
      if (previousKeys.current === 0 && providers.length > 0) advanceFrom(0);
      previousKeys.current = providers.length;
      setKeys(providers);
    },
    [advanceFrom],
  );
  const onLoad = useCallback((set: TaskSet | null) => setExamples(set), []);
  const onSaved = useCallback(
    (set: TaskSet) => {
      setExamples(set);
      advanceFrom(1);
    },
    [advanceFrom],
  );
  const onRun = useCallback(
    (latest: ProofRun | null, started: boolean) => {
      setRun(latest);
      if (started) go(3);
    },
    [go],
  );

  const current = step ?? 0;
  const statuses = [
    t.status.keys(keys?.length ?? 0),
    t.status.examples(examples?.cases.length ?? 0),
    t.status.models(Boolean(run)),
    t.status.results(!run ? 'none' : run.finishedAt === null ? 'running' : 'done'),
  ];

  return (
    <div className="space-y-6">
      <nav aria-label={t.label}>
        <div className="relative">
          {/* The rail fills as steps are reached: ProofLab's one motion. */}
          <div
            aria-hidden="true"
            className="absolute top-[1.375rem] right-[12.5%] left-[12.5%] h-px bg-line-strong"
          >
            <div
              className="prooflab-rail h-px bg-accent"
              style={{ width: `${(current / LAST) * 100}%` }}
            />
          </div>
          <ol className="relative grid grid-cols-4 gap-1">
            {t.names.map((name, i) => {
              const s = STEPS[i] ?? 0;
              const isCurrent = step !== null && s === current;
              const canGo = step !== null && reachable(s);
              const locked = t.locked(t.names[i - 1] ?? '');
              return (
                <li key={name} className="flex justify-center">
                  <button
                    type="button"
                    disabled={!canGo}
                    aria-current={isCurrent ? 'step' : undefined}
                    title={canGo ? undefined : locked}
                    onClick={() => go(s)}
                    className="group flex min-h-11 w-full flex-col items-center gap-1 rounded-xl px-1 py-1 text-center disabled:cursor-not-allowed"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative flex size-8 items-center justify-center rounded-full border text-sm ${
                        isCurrent
                          ? 'border-accent bg-surface font-medium text-fg'
                          : done[s]
                            ? 'border-accent bg-accent text-on-accent'
                            : 'border-line-strong bg-surface text-muted'
                      }`}
                    >
                      {done[s] && !isCurrent ? '✓' : i + 1}
                    </span>
                    <span
                      className={`text-sm ${
                        isCurrent
                          ? 'font-medium text-fg'
                          : canGo
                            ? 'text-fg group-hover:underline'
                            : 'text-muted'
                      }`}
                    >
                      {name}
                    </span>
                    <span aria-hidden="true" className="hidden text-muted text-xs sm:block">
                      {statuses[i]}
                    </span>
                    <span className="sr-only">
                      {`, ${statuses[i]}`}
                      {canGo ? '' : `, ${locked}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </nav>

      <div className="space-y-4">
        <p className="text-muted text-xs uppercase tracking-wide">
          <span ref={heading} tabIndex={-1} className="outline-none">
            {step === null ? '' : t.of(current + 1, LAST + 1)}
          </span>
        </p>
        {current === 2 ? <p className="text-muted text-sm">{t.modelsLede}</p> : null}
        <div hidden={current !== 0}>
          <KeysPanel onChange={onKeys} />
        </div>
        <div hidden={current !== 1}>
          <CasesEditor projectId={projectId} onSaved={onSaved} onLoad={onLoad} />
        </div>
        <div hidden={current < 2}>
          <RunPanel
            projectId={projectId}
            candidates={candidates}
            keyProviders={keys ?? []}
            part={current === 3 ? 'results' : 'setup'}
            onRun={onRun}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-line border-t pt-4">
        <button
          type="button"
          disabled={step === null || current === 0}
          onClick={() => go((current - 1) as Step)}
          className={`${nav} border border-line-strong hover:bg-raised`}
        >
          {t.back}
        </button>
        {current === LAST ? (
          <button
            type="button"
            onClick={() => go(2)}
            className={`${nav} border border-line-strong hover:bg-raised`}
          >
            {t.again}
          </button>
        ) : (
          <button
            type="button"
            disabled={step === null || !done[current]}
            onClick={() => go((current + 1) as Step)}
            className={
              current === 2
                ? `${nav} border border-line-strong hover:bg-raised`
                : `${nav} bg-accent font-medium text-on-accent`
            }
          >
            {current === 2 ? t.lastResults : t.next}
          </button>
        )}
      </div>
    </div>
  );
}
