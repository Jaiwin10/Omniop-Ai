'use client';

import {
  type ModelSummary,
  type ResolvedField,
  startingTwin,
  TYPICAL_TOKENS,
} from '@omniop/contracts';
import { usageCost } from '@omniop/economics';
import { useId, useMemo, useState } from 'react';
import { en } from '../../lib/i18n/en';
import { CurrencyPicker, MoneyProvider, rateNote, useMoney } from '../money-provider';
import { StressTest } from '../twin/stress-test';
import { formatField } from './format';

const t = en.costCalculator;
type Job = keyof typeof t.jobs;
const JOBS = Object.keys(t.jobs) as Job[];
type Field = 'people' | 'usesPerPerson' | 'tokensIn' | 'tokensOut';
const FIELDS: Field[] = ['people', 'usesPerPerson', 'tokensIn', 'tokensOut'];
const MAX: Record<Field, number> = {
  people: 100_000_000,
  usesPerPerson: 10_000,
  tokensIn: 10_000_000,
  tokensOut: 10_000_000,
};
const control =
  'block min-h-11 w-full rounded-xl border border-line-strong bg-surface px-3 py-2 text-fg focus-visible:border-focus';
const tokensFor = (job: Job) => {
  const tokens = TYPICAL_TOKENS[job] ?? { in: 0, out: 0 };
  return { tokensIn: String(tokens.in), tokensOut: String(tokens.out) };
};

type Price = { input: string; output: string };
/** The same price twice, unless sources disagree: then the lowest and highest of what they say. */
type Prices = { low: Price; high: Price };

const byAmount = (a: string, b: string) => Number(a) - Number(b);

/** What the sources say a field costs, cheapest first; empty when nobody lists it. */
function said(field: ResolvedField | undefined): string[] {
  if (field?.status === 'disputed') return field.sources.map((s) => s.value).sort(byAmount);
  return field?.value ? [field.value] : [];
}

/** A model's text prices; 'unlisted' without a full price, null when text is the wrong measure. */
function pricesOf(model: ModelSummary): Prices | 'unlisted' | null {
  const both = [model.fields.input_modalities, model.fields.output_modalities];
  if (both.some((m) => m?.value && !m.value.split(',').includes('text'))) return null;
  const input = said(model.fields.input_price);
  const output = said(model.fields.output_price);
  const [lowIn, highIn, lowOut, highOut] = [input[0], input.at(-1), output[0], output.at(-1)];
  if (!lowIn || !highIn || !lowOut || !highOut) return 'unlisted';
  return { low: { input: lowIn, output: lowOut }, high: { input: highIn, output: highOut } };
}

/** "What would this cost me?" from the listed prices and the person's own numbers. No AI call. */
export function CostCalculator({ model }: { model: ModelSummary }) {
  const prices = pricesOf(model);
  if (!prices) return null;
  return (
    <section
      aria-labelledby="cost-calculator"
      className="rounded-2xl border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="cost-calculator" className="font-medium text-lg">
        {t.title}
      </h2>
      {prices === 'unlisted' ? (
        <p className="mt-1 text-muted text-sm">{t.unlisted}</p>
      ) : (
        <MoneyProvider>
          <Calculator prices={prices} model={model} />
        </MoneyProvider>
      )}
    </section>
  );
}

function Calculator({ prices: { low, high }, model }: { prices: Prices; model: ModelSummary }) {
  const id = useId();
  const { show, currency, rates } = useMoney();
  const [job, setJob] = useState<Job>('chat_assistant');
  const [draft, setDraft] = useState<Record<Field, string>>({
    people: '1000',
    usesPerPerson: '20',
    ...tokensFor('chat_assistant'),
  });

  const numbers = Object.fromEntries(FIELDS.map((f) => [f, Number(draft[f])])) as Record<
    Field,
    number
  >;
  const valid = FIELDS.every(
    (f) => /^\d+$/.test(draft[f].trim()) && numbers[f] >= 0 && numbers[f] <= MAX[f],
  );
  const costAt = (price: Price) =>
    usageCost({ inputPerM: price.input, outputPerM: price.output, ...numbers });
  const cost = valid ? { low: costAt(low), high: costAt(high) } : null;
  const range = (from: string, to: string) => (from === to ? from : `${from} – ${to}`);
  const disagree = low.input !== high.input || low.output !== high.output;
  const note = rateNote(currency, rates);

  return (
    <>
      <div className="mt-4 grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label htmlFor={`${id}-job`} className="block text-sm">
              {t.job}
            </label>
            <select
              id={`${id}-job`}
              value={job}
              onChange={(event) => {
                const next = event.target.value as Job;
                setJob(next);
                setDraft({ ...draft, ...tokensFor(next) });
              }}
              className={control}
            >
              {JOBS.map((j) => (
                <option key={j} value={j}>
                  {t.jobs[j]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            {FIELDS.map((f) => (
              <div key={f}>
                <label htmlFor={`${id}-${f}`} className="block text-sm">
                  {t.fields[f]}
                </label>
                <input
                  id={`${id}-${f}`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft[f]}
                  onChange={(event) => setDraft({ ...draft, [f]: event.target.value })}
                  className={control}
                />
              </div>
            ))}
          </div>
          <p className="text-muted text-sm">{t.tokensHelp}</p>
        </div>
        <div>
          <div aria-live="polite">
            {cost ? (
              <>
                <p
                  className={`font-medium leading-tight tracking-[-0.03em] ${disagree ? 'text-2xl' : 'text-4xl'}`}
                >
                  {range(show(cost.low.monthlyUsd), show(cost.high.monthlyUsd))}
                </p>
                <p className="mt-1 text-muted">{t.perMonth}</p>
                <p className="mt-3 text-sm">
                  {t.perUse(range(show(cost.low.perUseUsd), show(cost.high.perUseUsd)))}
                </p>
              </>
            ) : (
              <p className="text-sm">{t.invalid}</p>
            )}
          </div>
          {disagree ? <p className="mt-3 text-sm">{t.disputed}</p> : null}
          <p className="mt-3 text-muted text-sm">
            {t.basis(
              range(formatField('input_price', low.input), formatField('input_price', high.input)),
              range(
                formatField('output_price', low.output),
                formatField('output_price', high.output),
              ),
            )}
          </p>
          {note ? <p className="mt-1 text-muted text-sm">{note}</p> : null}
          <div className="mt-3">
            <CurrencyPicker id={`${id}-currency`} />
          </div>
        </div>
      </div>
      {valid && numbers.people > 0 && numbers.usesPerPerson > 0 ? (
        <Stress job={job} price={high} model={model} numbers={numbers} disagree={disagree} />
      ) : null}
    </>
  );
}

/** ChronoTwin on one model, opened on request: the same numbers, when things go wrong. */
function Stress({
  job,
  price,
  model,
  numbers,
  disagree,
}: {
  job: Job;
  price: Price;
  model: ModelSummary;
  numbers: Record<Field, number>;
  disagree: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [inputs, setInputs] = useState(() => startingTwin({ usesTools: false }));
  const cached = said(model.fields.cache_read_price).at(-1);
  const { people, usesPerPerson, tokensIn, tokensOut } = numbers;
  const parts = useMemo(
    () => [
      {
        id: model.modelKey,
        name: t.jobs[job],
        capability: job,
        callsPerMonth: people * usesPerPerson,
        tokensIn,
        tokensOut,
        model: {
          providerId: model.providerId,
          modelKey: model.modelKey,
          displayName: model.displayName,
          inputPerM: price.input,
          outputPerM: price.output,
          cachedInputPerM: cached,
        },
      },
    ],
    [model, job, people, usesPerPerson, tokensIn, tokensOut, price.input, price.output, cached],
  );
  return (
    <details
      className="mt-6 border-line border-t pt-2"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
        {t.stress}
      </summary>
      {open ? (
        <div className="space-y-4 pt-3">
          <p className="text-muted text-sm">{en.twin.lede}</p>
          {disagree ? <p className="text-sm">{t.stressDisputed}</p> : null}
          <StressTest
            parts={parts}
            usesPerPerson={usesPerPerson}
            people={people}
            inputs={inputs}
            onChange={setInputs}
          />
        </div>
      ) : null}
    </details>
  );
}
