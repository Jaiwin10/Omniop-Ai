import { CapabilityId, CURRENCIES, type ProjectBrief } from '@omniop/contracts';
import { z } from 'zod';
import { CAPABILITIES } from './capabilities';

/**
 * Omniop's yardstick for turning a description into a brief (KI-43). A labelled case says what a
 * careful reader would take from its description; `scoreCase` compares one brief with that, and
 * `summarize` adds the cases up. Pure functions: the live run is `eval-cli.ts`.
 */

/** One required part: a capability, or a group where any one of them does the job. */
const Requirement = z.union([CapabilityId, z.array(CapabilityId).min(2)]);

/** Facts the description states or clearly implies. Text facts match words, case ignored. */
const ExpectedFacts = z
  .object({
    /** `null`: the description gives no number of people (perhaps a volume of work instead). */
    monthlyUsers: z.number().int().positive().nullable().optional(),
    requestsPerUserPerMonth: z
      .object({ min: z.number().min(0), max: z.number().min(0) })
      .nullable()
      .optional(),
    budget: z.object({ amount: z.number().min(0), currency: z.enum(CURRENCIES) }).optional(),
    /** Every one of these languages, by name or two-letter code. */
    languages: z.array(z.string().min(1)).min(1).optional(),
    sensitiveData: z.boolean().optional(),
    /** Any one of these words in the place named. */
    dataResidency: z.array(z.string().min(1)).min(1).optional(),
    latency: z.enum(['interactive', 'batch']).optional(),
    /** Every one of these words, each in some integration. */
    integrations: z.array(z.string().min(1)).min(1).optional(),
    /** Every one of these words, each in some constraint. */
    constraints: z.array(z.string().min(1)).min(1).optional(),
  })
  .strict();

const Common = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** `dev` cases are for tuning; `holdout` cases only confirm a change, so it is not fitted to them. */
  split: z.enum(['dev', 'holdout']),
  description: z.string().min(1),
};

export const EvaluationCase = z.discriminatedUnion('kind', [
  z
    .object({
      ...Common,
      kind: z.literal('project'),
      required: z.array(Requirement).min(1),
      /** Reasonable extras: neither credited nor counted as wrong. Anything else is wrong. */
      acceptable: z.array(CapabilityId).default([]),
      facts: ExpectedFacts.default({}),
    })
    .strict(),
  z.object({ ...Common, kind: z.literal('not_a_project') }).strict(),
]);
export type EvaluationCase = z.infer<typeof EvaluationCase>;

export function parseCases(json: unknown): EvaluationCase[] {
  return z.array(EvaluationCase).parse(json);
}

/** What one extraction produced. */
export type Outcome =
  | { kind: 'project'; brief: ProjectBrief }
  | { kind: 'not_a_project' }
  | { kind: 'invalid' }
  | { kind: 'error'; error: string };

type FactField = keyof z.infer<typeof ExpectedFacts>;
export type FactCheck = { field: FactField; ok: boolean; expected: unknown; got: unknown };

export type CaseScore = {
  id: string;
  split: EvaluationCase['split'];
  kind: EvaluationCase['kind'];
  outcome: Outcome['kind'];
  /** Project or not, decided right; null when the provider failed and nothing was decided. */
  decisionCorrect: boolean | null;
  required: number;
  hits: number;
  /** Missed requirements, a group written `a|b`. */
  missed: string[];
  aiRequired: number;
  aiHits: number;
  predicted: number;
  /** Listed but neither required nor acceptable. */
  wrong: CapabilityId[];
  /** The wrong ones that need a model: each adds a model and a cost to the plan. */
  wrongAi: CapabilityId[];
  facts: FactCheck[];
  /** Numbers the brief assumed although the description never gave them. */
  invented: FactField[];
};

const needsAi = (id: CapabilityId) => CAPABILITIES[id].verdict !== 'no_ai';
const NUMBERS = ['monthlyUsers', 'requestsPerUserPerMonth', 'budget'] as const;
const FACT_ORDER: FactField[] = [
  'monthlyUsers',
  'requestsPerUserPerMonth',
  'budget',
  'languages',
  'sensitiveData',
  'dataResidency',
  'latency',
  'integrations',
  'constraints',
];

/** Two-letter codes for the languages the evaluation set names, so `hi` counts as Hindi. */
const LANGUAGE_CODES: Record<string, string> = {
  english: 'en',
  hindi: 'hi',
  marathi: 'mr',
  spanish: 'es',
  french: 'fr',
  german: 'de',
  polish: 'pl',
  czech: 'cs',
  hungarian: 'hu',
  tamil: 'ta',
  bengali: 'bn',
  arabic: 'ar',
  portuguese: 'pt',
  japanese: 'ja',
};
const lower = (text: string) => text.toLowerCase().trim();
const speaks = (listed: string[], language: string) => {
  const name = lower(language);
  return listed.some((l) => lower(l) === name || lower(l) === LANGUAGE_CODES[name]);
};
const mentions = (values: string[], word: string) =>
  values.some((value) => lower(value).includes(lower(word)));

function checkFact(
  field: FactField,
  expected: z.infer<typeof ExpectedFacts>,
  brief: ProjectBrief | null,
): FactCheck {
  const want = expected[field];
  const got = brief ? (brief as Record<string, unknown>)[field] : undefined;
  const value = (got as { value?: unknown } | undefined)?.value;
  let ok = false;
  if (brief && want === null) {
    // Nothing to read: a number here was taken from something else, such as calls or forms.
    ok = got === undefined;
  } else if (brief) {
    switch (field) {
      case 'monthlyUsers':
      case 'sensitiveData':
      case 'latency':
        ok = value === want;
        break;
      case 'requestsPerUserPerMonth': {
        const range = want as { min: number; max: number };
        ok = typeof value === 'number' && value >= range.min && value <= range.max;
        break;
      }
      case 'budget': {
        const money = want as { amount: number; currency: string };
        const b = value as { amount: number; currency: string } | undefined;
        ok = !!b && Math.abs(b.amount - money.amount) < 0.5 && b.currency === money.currency;
        break;
      }
      case 'languages':
        ok = Array.isArray(value) && (want as string[]).every((l) => speaks(value as string[], l));
        break;
      case 'dataResidency':
        ok = typeof value === 'string' && (want as string[]).some((w) => mentions([value], w));
        break;
      case 'integrations':
      case 'constraints': {
        const listed = (brief[field] ?? []).map((f) => f.value);
        ok = (want as string[]).every((w) => mentions(listed, w));
        break;
      }
    }
  }
  return { field, ok, expected: want, got: value };
}

/** Scores one outcome against its case. */
export function scoreCase(c: EvaluationCase, outcome: Outcome): CaseScore {
  const base = {
    id: c.id,
    split: c.split,
    kind: c.kind,
    outcome: outcome.kind,
    decisionCorrect: outcome.kind === 'error' ? null : outcome.kind === c.kind,
    required: 0,
    hits: 0,
    missed: [] as string[],
    aiRequired: 0,
    aiHits: 0,
    predicted: 0,
    wrong: [] as CapabilityId[],
    wrongAi: [] as CapabilityId[],
    facts: [] as FactCheck[],
    invented: [] as FactField[],
  };
  if (c.kind !== 'project') return base;

  const brief = outcome.kind === 'project' ? outcome.brief : null;
  const listed = new Set<CapabilityId>((brief?.capabilities ?? []).map((x) => x.id));
  const allowed = new Set<CapabilityId>(c.acceptable);
  for (const requirement of c.required) {
    const options = Array.isArray(requirement) ? requirement : [requirement];
    for (const id of options) allowed.add(id);
    const ai = options.some(needsAi);
    const hit = options.some((id) => listed.has(id));
    base.required += 1;
    if (ai) base.aiRequired += 1;
    if (hit) {
      base.hits += 1;
      if (ai) base.aiHits += 1;
    } else base.missed.push(options.join('|'));
  }
  base.predicted = listed.size;
  base.wrong = [...listed].filter((id) => !allowed.has(id));
  base.wrongAi = base.wrong.filter(needsAi);
  const expected = c.facts;
  base.facts = FACT_ORDER.filter((field) => expected[field] !== undefined).map((field) =>
    checkFact(field, expected, brief),
  );
  if (brief) {
    base.invented = NUMBERS.filter(
      (field) => expected[field] === undefined && brief[field]?.origin === 'assumed',
    );
  }
  return base;
}

/** What one case cost to run. */
export type Usage = {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Time spent waiting for the provider, pauses excluded. */
  ms: number;
};
/** `repairs`: why the first reply did not validate, when a repair call followed. */
export type Measured = Usage & { outcome: Outcome; repairs?: string[] };
export type CaseResult = CaseScore &
  Usage & { brief?: ProjectBrief; error?: string; repairs?: string[] };

/**
 * Runs the cases one after another. Stops after `stopAfterErrors` provider errors in a row:
 * a used-up daily quota fails every later call too, and each try still counts against it.
 */
export async function runCases(
  cases: readonly EvaluationCase[],
  extract: (c: EvaluationCase) => Promise<Measured>,
  options: { stopAfterErrors?: number; onResult?: (result: CaseResult) => void } = {},
): Promise<{ results: CaseResult[]; stopped: boolean }> {
  const stopAfter = options.stopAfterErrors ?? 2;
  const results: CaseResult[] = [];
  let errorsInARow = 0;
  for (const c of cases) {
    const { outcome, repairs, ...usage } = await extract(c);
    const result: CaseResult = {
      ...scoreCase(c, outcome),
      ...usage,
      ...(repairs ? { repairs } : {}),
      ...(outcome.kind === 'project' ? { brief: outcome.brief } : {}),
      ...(outcome.kind === 'error' ? { error: outcome.error } : {}),
    };
    results.push(result);
    options.onResult?.(result);
    errorsInARow = outcome.kind === 'error' ? errorsInARow + 1 : 0;
    if (errorsInARow >= stopAfter) return { results, stopped: true };
  }
  return { results, stopped: false };
}

const ratio = (part: number, whole: number) => (whole === 0 ? null : part / whole);
const sum = (results: readonly CaseResult[], pick: (r: CaseResult) => number) =>
  results.reduce((total, r) => total + pick(r), 0);

export type Summary = ReturnType<typeof summarize>;

/**
 * The run in numbers. Quality counts only cases the provider answered; usage counts every call.
 * Recall and facts treat an unusable reply as getting nothing right, as a person would see it.
 */
export function summarize(results: readonly CaseResult[]) {
  const scored = results.filter((r) => r.outcome !== 'error');
  const projects = scored.filter((r) => r.kind === 'project');
  const briefs = projects.filter((r) => r.outcome === 'project');
  const facts = projects.flatMap((r) => r.facts);
  const calls = sum(results, (r) => r.calls);
  return {
    cases: results.length,
    scored: scored.length,
    providerErrors: results.length - scored.length,
    decisionAccuracy: ratio(scored.filter((r) => r.decisionCorrect).length, scored.length),
    /** Projects whose reply never validated, even after the repair. */
    invalid: projects.filter((r) => r.outcome === 'invalid').length,
    /** Answered cases whose first reply needed a repair call (slower and dearer). */
    repaired: scored.filter((r) => r.calls > 1).length,
    recall: ratio(
      sum(projects, (r) => r.hits),
      sum(projects, (r) => r.required),
    ),
    aiRecall: ratio(
      sum(projects, (r) => r.aiHits),
      sum(projects, (r) => r.aiRequired),
    ),
    wrongPerBrief: ratio(
      sum(briefs, (r) => r.wrong.length),
      briefs.length,
    ),
    wrongAiPerBrief: ratio(
      sum(briefs, (r) => r.wrongAi.length),
      briefs.length,
    ),
    /** Required parts among all listed: the measure used before 2026-12-29 (stricter labels). */
    strictPrecision: ratio(
      sum(briefs, (r) => r.hits),
      sum(briefs, (r) => r.predicted),
    ),
    factAccuracy: ratio(facts.filter((f) => f.ok).length, facts.length),
    facts: facts.length,
    invented: sum(briefs, (r) => r.invented.length),
    calls,
    inputTokens: sum(results, (r) => r.inputTokens),
    outputTokens: sum(results, (r) => r.outputTokens),
    costUsd: sum(results, (r) => r.costUsd),
    msPerCall: ratio(
      sum(results, (r) => r.ms),
      calls,
    ),
  };
}
