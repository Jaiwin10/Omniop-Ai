'use client';

import type { BlueprintView, ProofRun, TaskSet } from '@omniop/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { CasesEditor } from './cases';
import { KeysPanel } from './keys';
import { type Candidate, RunPanel } from './runs';

/** 0 Examples, 1 Key, 2 Models, 3 Results. */
type Step = 0 | 1 | 2 | 3;
const STEPS: Step[] = [0, 1, 2, 3];
const LAST: Step = 3;
const EXAMPLES: Step = 0;
const KEY: Step = 1;
const MODELS: Step = 2;
const RESULTS: Step = 3;
/**
 * What each step waits for. Examples and the key are open from the start: drafting examples
 * runs on Omniop's AI, so it needs no key of the person's own; only running a test does.
 */
const NEEDS: Record<Step, Step[]> = { 0: [], 1: [], 2: [EXAMPLES, KEY], 3: [MODELS] };

/**
 * ProofLab as four guided steps: examples, a key, models, results. One step shows at a time,
 * each opening once what it needs is done; every panel stays mounted (hidden), so nothing
 * typed is lost between steps. Returning to a project opens where the person left off, and
 * saving examples, saving a key or starting a run moves on to what is still missing.
 */
export function ProofLab({
  projectId,
  view,
  onPlanChange,
}: {
  projectId: string;
  view: BlueprintView;
  /** Called with the redesigned plan after a tested model is put in it (or taken out). */
  onPlanChange?: (view: BlueprintView) => void;
}) {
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
    0: Boolean(examples),
    1: (keys?.length ?? 0) > 0,
    2: Boolean(run),
    3: Boolean(run?.finishedAt),
  };
  const missing = (s: Step) => NEEDS[s].filter((p) => !done[p]);
  const reachable = (s: Step) => missing(s).length === 0;

  const go = useCallback((next: Step) => {
    moved.current = true;
    setStep(next);
  }, []);
  /** Moves on to `to`, only if the person is still on the step that just finished. */
  const advanceFrom = useCallback((from: Step, to: Step) => {
    setStep((s) => {
      if (s !== from) return s;
      moved.current = true;
      return to;
    });
  }, []);

  // Once everything has loaded, start where the person left off.
  useEffect(() => {
    if (step !== null || keys === null || examples === undefined || run === undefined) return;
    setStep(run ? RESULTS : !examples ? EXAMPLES : keys.length === 0 ? KEY : MODELS);
  }, [step, keys, examples, run]);

  useEffect(() => {
    if (step !== null && moved.current) heading.current?.focus();
  }, [step]);

  // Read in the callbacks below without making them change on every save.
  const has = useRef({ examples: false, keys: false });
  has.current = { examples: Boolean(examples), keys: (keys?.length ?? 0) > 0 };

  const previousKeys = useRef<number | null>(null);
  const onKeys = useCallback(
    (providers: string[]) => {
      // The first key saved moves on: to models, or back to examples if none are saved yet.
      if (previousKeys.current === 0 && providers.length > 0) {
        advanceFrom(KEY, has.current.examples ? MODELS : EXAMPLES);
      }
      previousKeys.current = providers.length;
      setKeys(providers);
    },
    [advanceFrom],
  );
  const onLoad = useCallback((set: TaskSet | null) => setExamples(set), []);
  // A suggested instruction saved from the results: the editor reloads, so it never saves the old one back.
  const [editorKey, setEditorKey] = useState(0);
  const onSetChange = useCallback((set: TaskSet) => {
    setExamples(set);
    setEditorKey((n) => n + 1);
  }, []);
  const onSaved = useCallback(
    (set: TaskSet) => {
      setExamples(set);
      advanceFrom(EXAMPLES, has.current.keys ? MODELS : KEY);
    },
    [advanceFrom],
  );
  const onRun = useCallback(
    (latest: ProofRun | null, started: boolean) => {
      setRun(latest);
      if (started) go(RESULTS);
    },
    [go],
  );

  const current = step ?? 0;
  const statuses = [
    t.status.examples(examples?.cases.length ?? 0),
    t.status.keys(keys?.length ?? 0),
    t.status.models(Boolean(run)),
    t.status.results(!run ? 'none' : run.finishedAt === null ? 'running' : 'done'),
  ];

  return (
    <div className="space-y-6">
      <nav aria-label={t.label}>
        <ol className="grid grid-cols-4 gap-2">
          {t.names.map((name, i) => {
            const s = STEPS[i] ?? 0;
            const isCurrent = step !== null && s === current;
            const canGo = step !== null && reachable(s);
            const locked = t.locked(missing(s).map((p) => t.names[p] ?? ''));
            return (
              <li key={name}>
                {/* The line above each step says where you are: here, done, or still to come. */}
                <button
                  type="button"
                  disabled={!canGo}
                  aria-current={isCurrent ? 'step' : undefined}
                  title={canGo ? undefined : locked}
                  onClick={() => go(s)}
                  className={`group flex min-h-11 w-full flex-col items-start border-t-2 pt-2 text-left text-sm disabled:cursor-not-allowed ${
                    isCurrent ? 'border-fg' : done[s] ? 'border-accent' : 'border-line'
                  }`}
                >
                  <span
                    className={
                      isCurrent
                        ? 'font-medium text-fg'
                        : canGo
                          ? 'text-fg group-hover:underline'
                          : 'text-muted'
                    }
                  >
                    {name}
                  </span>
                  <span aria-hidden="true" className="hidden text-muted sm:block">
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
      </nav>

      <div className="space-y-4">
        <p className="text-muted text-sm">
          <span ref={heading} tabIndex={-1} className="outline-none">
            {step === null ? '' : t.of(current + 1, LAST + 1)}
          </span>
        </p>
        {current === MODELS ? <p className="text-muted text-sm">{t.modelsLede}</p> : null}
        {current === KEY ? <p className="text-muted text-sm">{t.keyLede}</p> : null}
        <div hidden={current !== EXAMPLES}>
          <CasesEditor key={editorKey} projectId={projectId} onSaved={onSaved} onLoad={onLoad} />
        </div>
        <div hidden={current !== KEY}>
          <KeysPanel onChange={onKeys} />
        </div>
        <div hidden={current < MODELS}>
          <RunPanel
            projectId={projectId}
            candidates={candidates}
            assumptions={view.assumptions}
            savedSet={examples ?? null}
            onSetChange={onSetChange}
            keyProviders={keys ?? []}
            part={current === RESULTS ? 'results' : 'setup'}
            onRun={onRun}
            {...(onPlanChange ? { onPlanChange } : {})}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-line border-t pt-4">
        <button
          type="button"
          disabled={step === null || current === 0}
          onClick={() => go((current - 1) as Step)}
          className="btn btn-plain"
        >
          {t.back}
        </button>
        {current === LAST ? (
          <button type="button" onClick={() => go(MODELS)} className="btn btn-plain">
            {t.again}
          </button>
        ) : (
          <button
            type="button"
            disabled={step === null || !done[current] || !reachable((current + 1) as Step)}
            onClick={() => go((current + 1) as Step)}
            className="btn btn-plain"
          >
            {current === MODELS ? t.lastResults : t.next}
          </button>
        )}
      </div>
    </div>
  );
}
