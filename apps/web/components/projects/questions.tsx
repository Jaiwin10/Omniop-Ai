'use client';

import { type Answer, CURRENCIES, ProjectView, type Question } from '@omniop/contracts';
import { useId, useState } from 'react';
import { apiRequest } from '../../lib/api';
import { en } from '../../lib/i18n/en';
import { Checkbox } from '../models/checkbox';

const input =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-fg focus-visible:border-focus';

/** At most five questions; each can be skipped, and says what Omniop assumes if it is. */
export function Questions(props: {
  projectId: string;
  questions: Question[];
  onSaved: (view: ProjectView) => void;
}) {
  const t = en.projects;
  const id = useId();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [skipped, setSkipped] = useState<Record<string, boolean>>({});
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key: string, value: unknown) => setValues((v) => ({ ...v, [key]: value }));

  async function save() {
    const answers: Answer[] = [];
    for (const q of props.questions) {
      if (skipped[q.id]) answers.push({ id: q.id, skip: true });
      else if (values[q.id] !== undefined && values[q.id] !== '')
        answers.push({ id: q.id, value: values[q.id] });
    }
    if (answers.length === 0) return;
    setBusy(true);
    setError(false);
    const result = await apiRequest(
      `/v1/projects/${props.projectId}/answers`,
      { method: 'POST', json: { answers } },
      ProjectView,
    );
    setBusy(false);
    if (!result.ok) {
      setError(true);
      return;
    }
    setValues({});
    setSkipped({});
    props.onSaved(result.data);
  }

  const control = (q: Question) => {
    const key = `${id}-${q.id}`;
    const off = skipped[q.id] === true;
    switch (q.kind) {
      case 'number':
        return (
          <input
            id={key}
            type="number"
            min="1"
            inputMode="numeric"
            disabled={off}
            value={String(values[q.id] ?? '')}
            onChange={(e) => set(q.id, e.target.value === '' ? undefined : Number(e.target.value))}
            className={input}
          />
        );
      case 'money': {
        const money = (values[q.id] as { amount?: number; currency?: string } | undefined) ?? {};
        return (
          <div className="flex gap-2">
            <div className="flex-1">
              <label htmlFor={`${key}-amount`} className="sr-only">
                {t.money.amount}
              </label>
              <input
                id={`${key}-amount`}
                type="number"
                min="0"
                disabled={off}
                value={money.amount === undefined ? '' : String(money.amount)}
                onChange={(e) =>
                  set(
                    q.id,
                    e.target.value === ''
                      ? undefined
                      : { amount: Number(e.target.value), currency: money.currency ?? 'USD' },
                  )
                }
                className={input}
              />
            </div>
            <div className="w-28">
              <label htmlFor={`${key}-currency`} className="sr-only">
                {t.money.currency}
              </label>
              <select
                id={`${key}-currency`}
                disabled={off}
                value={money.currency ?? 'USD'}
                onChange={(e) => set(q.id, { amount: money.amount ?? 0, currency: e.target.value })}
                className={input}
              >
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
        );
      }
      case 'yes_no':
      case 'choice': {
        const options =
          q.kind === 'yes_no'
            ? [
                { value: 'true', label: t.yes },
                { value: 'false', label: t.no },
              ]
            : (q.options ?? []);
        return (
          <div className="flex flex-wrap gap-x-4">
            {options.map((o) => (
              <label key={o.value} className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={key}
                  disabled={off}
                  checked={String(values[q.id]) === o.value}
                  onChange={() => set(q.id, q.kind === 'yes_no' ? o.value === 'true' : o.value)}
                  className="size-5 accent-[var(--o-accent)]"
                />
                {o.label}
              </label>
            ))}
          </div>
        );
      }
      case 'languages':
        return (
          <input
            id={key}
            disabled={off}
            aria-describedby={`${key}-help`}
            value={((values[q.id] as string[] | undefined) ?? []).join(', ')}
            onChange={(e) =>
              set(
                q.id,
                e.target.value
                  .split(',')
                  .map((l) => l.trim())
                  .filter(Boolean),
              )
            }
            className={input}
          />
        );
    }
  };

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {props.questions.map((q) => (
        <fieldset key={q.id} className="space-y-2">
          <legend className="font-medium">
            {q.kind === 'number' || q.kind === 'languages' ? (
              <label htmlFor={`${id}-${q.id}`}>{q.prompt}</label>
            ) : (
              q.prompt
            )}
          </legend>
          {control(q)}
          {q.kind === 'languages' ? (
            <p id={`${id}-${q.id}-help`} className="text-muted text-xs">
              {t.languagesHelp}
            </p>
          ) : null}
          <p className="text-muted text-sm">{q.defaultLabel}</p>
          <Checkbox
            ariaLabel={t.skipQuestion(q.prompt)}
            checked={skipped[q.id] === true}
            onChange={(on) => setSkipped((s) => ({ ...s, [q.id]: on }))}
            label={<span aria-hidden="true">Skip</span>}
          />
        </fieldset>
      ))}
      {error ? (
        <p role="alert" className="text-danger-fg text-sm">
          {t.answersFailed}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 font-medium text-on-accent"
      >
        {t.saveAnswers}
      </button>
    </form>
  );
}
