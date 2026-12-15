'use client';

import { type Expectation, TaskSet } from '@omniop/contracts';
import { useEffect, useState } from 'react';
import { apiRequest, serverMessage } from '../../lib/api';
import { en } from '../../lib/i18n/en';

type Kind = Expectation['kind'];
type Draft = { input: string; kind: Kind; value: string; none: string };
const blank = (): Draft => ({ input: '', kind: 'exact', value: '', none: '' });
const list = (text: string) =>
  text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
const field =
  'block w-full min-h-11 rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg focus-visible:border-focus';

function toDraft(expected: Expectation, input: string): Draft {
  if (expected.kind === 'exact') return { input, kind: 'exact', value: expected.value, none: '' };
  if (expected.kind === 'contains')
    return {
      input,
      kind: 'contains',
      value: expected.all.join(', '),
      none: expected.none.join(', '),
    };
  if (expected.kind === 'json')
    return { input, kind: 'json', value: expected.required.join(', '), none: '' };
  return { input, kind: 'review', value: '', none: '' };
}

function toExpected(d: Draft): Expectation {
  if (d.kind === 'exact') return { kind: 'exact', value: d.value.trim() };
  if (d.kind === 'contains') return { kind: 'contains', all: list(d.value), none: list(d.none) };
  if (d.kind === 'json') return { kind: 'json', required: list(d.value) };
  return { kind: 'review' };
}

/** The project's private examples and how each answer is checked. */
export function CasesEditor({
  projectId,
  onSaved,
  onLoad,
}: {
  projectId: string;
  /** Called when the person saves examples. */
  onSaved: (set: TaskSet) => void;
  /** Called once the saved examples (or none) have loaded. */
  onLoad?: (set: TaskSet | null) => void;
}) {
  const t = en.prooflab.cases;
  const [loaded, setLoaded] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [maxTokens, setMaxTokens] = useState('512');
  const [drafts, setDrafts] = useState<Draft[]>([blank()]);
  const [status, setStatus] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const empty = !hasSaved && drafts.every((d) => d.input.trim() === '');

  // Omniop's own AI drafts examples from the brief; the person corrects them and saves.
  async function draftFromProject() {
    setDrafting(true);
    setStatus(t.draft.working);
    const result = await apiRequest<{ taskSet: TaskSet }>(
      `/v1/projects/${projectId}/prooflab/set/draft`,
      { method: 'POST', json: {} },
    );
    setDrafting(false);
    if (!result.ok) {
      setStatus(serverMessage(result) ?? t.draft.failed);
      return;
    }
    const set = result.data.taskSet;
    setInstructions(set.instructions);
    setMaxTokens(String(set.maxOutputTokens));
    setDrafts(set.cases.map((c) => toDraft(c.expected, c.input)));
    setStatus(t.draft.done);
  }

  useEffect(() => {
    void apiRequest<{ taskSet: TaskSet | null }>(`/v1/projects/${projectId}/prooflab/set`).then(
      (result) => {
        if (result.ok && result.data.taskSet) {
          const set = result.data.taskSet;
          setInstructions(set.instructions);
          setMaxTokens(String(set.maxOutputTokens));
          setDrafts(set.cases.map((c) => toDraft(c.expected, c.input)));
          setHasSaved(true);
        }
        onLoad?.(result.ok ? result.data.taskSet : null);
        setLoaded(true);
      },
    );
  }, [projectId, onLoad]);

  const update = (i: number, patch: Partial<Draft>) =>
    setDrafts((current) => current.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  async function save() {
    const candidate = {
      instructions: instructions.trim(),
      maxOutputTokens: Number(maxTokens),
      cases: drafts.map((d, i) => ({
        id: `example-${i + 1}`,
        input: d.input.trim(),
        expected: toExpected(d),
      })),
    };
    const parsed = TaskSet.safeParse(candidate);
    if (!parsed.success) {
      setStatus(t.invalid);
      return;
    }
    const result = await apiRequest(`/v1/projects/${projectId}/prooflab/set`, {
      method: 'PUT',
      json: parsed.data,
    });
    setStatus(result.ok ? t.saved : t.invalid);
    if (result.ok) {
      setHasSaved(true);
      onSaved(parsed.data);
    }
  }

  if (!loaded) return null;
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h3 className="font-medium">{t.title}</h3>
      <p className="text-muted text-sm">{t.lede}</p>
      {empty ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-4">
          <p className="flex-1 text-sm">{t.draft.lede}</p>
          <button
            type="button"
            disabled={drafting}
            onClick={() => void draftFromProject()}
            className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised disabled:opacity-60"
          >
            {drafting ? t.draft.working : t.draft.button}
          </button>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <div>
          <label htmlFor="prooflab-instructions" className="block text-sm">
            {t.instructions}
          </label>
          <textarea
            id="prooflab-instructions"
            rows={2}
            maxLength={4000}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="prooflab-max-tokens" className="block text-sm">
            {t.maxTokens}
          </label>
          <input
            id="prooflab-max-tokens"
            inputMode="numeric"
            value={maxTokens}
            onChange={(e) => setMaxTokens(e.target.value)}
            className={field}
          />
        </div>
      </div>
      <ol className="space-y-4">
        {drafts.map((d, i) => {
          const n = i + 1;
          return (
            <li key={n} className="space-y-2 rounded-xl border border-line p-4">
              <label htmlFor={`prooflab-input-${n}`} className="block text-sm">
                {t.input} {n}
              </label>
              <textarea
                id={`prooflab-input-${n}`}
                rows={2}
                maxLength={8000}
                value={d.input}
                onChange={(e) => update(i, { input: e.target.value })}
                className={field}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`prooflab-check-${n}`} className="block text-sm">
                    {t.check}
                    <span className="sr-only"> {n}</span>
                  </label>
                  <select
                    id={`prooflab-check-${n}`}
                    value={d.kind}
                    onChange={(e) => update(i, { kind: e.target.value as Kind })}
                    className={field}
                  >
                    {(['exact', 'contains', 'json', 'review'] as const).map((k) => (
                      <option key={k} value={k}>
                        {t.checks[k]}
                      </option>
                    ))}
                  </select>
                </div>
                {d.kind === 'review' ? null : (
                  <div>
                    <label htmlFor={`prooflab-value-${n}`} className="block text-sm">
                      {d.kind === 'exact'
                        ? t.expected
                        : d.kind === 'contains'
                          ? t.mustInclude
                          : t.fields}
                      <span className="sr-only"> {n}</span>
                    </label>
                    <input
                      id={`prooflab-value-${n}`}
                      value={d.value}
                      onChange={(e) => update(i, { value: e.target.value })}
                      className={field}
                    />
                  </div>
                )}
                {d.kind === 'contains' ? (
                  <div>
                    <label htmlFor={`prooflab-none-${n}`} className="block text-sm">
                      {t.mustNotInclude}
                      <span className="sr-only"> {n}</span>
                    </label>
                    <input
                      id={`prooflab-none-${n}`}
                      value={d.none}
                      onChange={(e) => update(i, { none: e.target.value })}
                      className={field}
                    />
                  </div>
                ) : null}
              </div>
              {drafts.length > 1 ? (
                <button
                  type="button"
                  onClick={() => setDrafts((current) => current.filter((_, j) => j !== i))}
                  className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-4 text-sm hover:bg-raised"
                >
                  {t.remove(n)}
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={drafts.length >= 20}
          onClick={() => setDrafts((current) => [...current, blank()])}
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong px-5 text-sm hover:bg-raised disabled:opacity-60"
        >
          {t.add}
        </button>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
        >
          {t.save}
        </button>
        <p role="status" className="text-muted text-sm">
          {status}
        </p>
      </div>
    </form>
  );
}
