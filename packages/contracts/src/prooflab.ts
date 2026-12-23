import { z } from 'zod';

/** How a case's answer is checked. Deterministic checks first; `review` waits for a person. */
export const Expectation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('exact'), value: z.string().min(1).max(2000) }),
  z
    .object({
      kind: z.literal('contains'),
      all: z.array(z.string().trim().min(1).max(200)).max(10),
      none: z.array(z.string().trim().min(1).max(200)).max(10),
    })
    .refine((e) => e.all.length + e.none.length > 0, 'add at least one phrase'),
  z.object({
    kind: z.literal('json'),
    required: z.array(z.string().trim().min(1).max(100)).max(20),
  }),
  z.object({ kind: z.literal('review') }),
]);
export type Expectation = z.infer<typeof Expectation>;

export const ProofCase = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  input: z.string().min(1).max(8000),
  expected: Expectation,
});
export type ProofCase = z.infer<typeof ProofCase>;

/** A project's private examples. Inputs are the person's data: sent only to the models they pick. */
export const TaskSet = z.object({
  instructions: z.string().max(4000),
  cases: z.array(ProofCase).min(1).max(20),
  maxOutputTokens: z.number().int().min(16).max(4096),
});
export type TaskSet = z.infer<typeof TaskSet>;

/** A model as it was priced when the run started (catalog prices, kept with the run). */
export const ProofModel = z.object({
  providerId: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  inputPerM: z.string(),
  outputPerM: z.string(),
  cachedInputPerM: z.string().optional(),
});
export type ProofModel = z.infer<typeof ProofModel>;

const Usd = z.string().regex(/^\d+\.\d{9}$/);

export const ProofResult = z.object({
  id: z.uuid(),
  caseId: z.string(),
  providerId: z.string(),
  modelKey: z.string(),
  status: z.enum(['pending', 'done', 'failed', 'skipped']),
  /** The model's reply: untrusted data, shown as plain text only. */
  output: z.string().nullable(),
  autoPass: z.boolean().nullable(),
  reason: z.string(),
  humanPass: z.boolean().nullable(),
  latencyMs: z.number().int().nullable(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  costUsd: Usd,
  attempts: z.number().int(),
  errorKind: z.string().nullable(),
});
export type ProofResult = z.infer<typeof ProofResult>;

export const ProofModelSummary = z.object({
  providerId: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  cases: z.number().int(),
  passed: z.number().int(),
  failed: z.number().int(),
  needsReview: z.number().int(),
  errors: z.number().int(),
  retries: z.number().int(),
  medianLatencyMs: z.number().int().nullable(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  costUsd: Usd,
  /** Everything this model cost in the run divided by its passed cases; null when none passed. */
  costPerSuccessUsd: Usd.nullable(),
});
export type ProofModelSummary = z.infer<typeof ProofModelSummary>;

export const RunStatus = z.enum(['running', 'done', 'cancelled', 'stopped', 'interrupted']);

export const ProofRun = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  status: RunStatus,
  /** Why a run ended early, in plain words (spend limit, time limit, call limit), or null. */
  stopReason: z.string().nullable(),
  spendLimitUsd: z.string(),
  worstCaseUsd: Usd,
  spentUsd: Usd,
  models: z.array(ProofModel),
  cases: z.array(ProofCase),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  results: z.array(ProofResult),
  summary: z.array(ProofModelSummary),
});
export type ProofRun = z.infer<typeof ProofRun>;

export const StartRun = z.object({
  models: z
    .array(z.object({ providerId: z.string().min(1), modelKey: z.string().min(1) }))
    .min(1)
    .max(10),
  /** Run only these examples (for example the ones that went wrong); all of them when absent. */
  caseIds: z
    .array(z.string().regex(/^[a-z0-9-]{1,40}$/))
    .min(1)
    .max(20)
    .optional(),
  spendLimitUsd: z.string().regex(/^\d{1,2}(\.\d{1,2})?$/),
  confirm: z.boolean().default(false),
});
export type StartRun = z.infer<typeof StartRun>;

/** A model chosen for the plan from a ProofLab run, and the evidence it was chosen on. */
export const PreferredModel = z.object({
  providerId: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  runId: z.uuid(),
  passed: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  /** When the run finished: the date the evidence is from. */
  testedAt: z.iso.datetime(),
  chosenAt: z.iso.datetime(),
});
export type PreferredModel = z.infer<typeof PreferredModel>;

/** Choose a model from a finished run for the plan. */
export const UseModelBody = z.object({
  runId: z.uuid(),
  providerId: z.string().min(1).max(100),
  modelKey: z.string().min(1).max(300),
});

/** A suggested clearer instruction, written after a run by a model the person ran. */
export const ProofAdvice = z.object({
  instructions: z.string().trim().min(1).max(4000),
  why: z.string().trim().min(1).max(600),
});
export type ProofAdvice = z.infer<typeof ProofAdvice>;

/** Ask a model from a finished run for a clearer instruction, with the person's own key. */
export const AdviceBody = z.object({
  providerId: z.string().min(1).max(100),
  modelKey: z.string().min(1).max(300),
});

export const AdviceView = ProofAdvice.extend({
  displayName: z.string(),
  /** What the call cost on the person's key. */
  costUsd: Usd,
  /** How many wrong answers the model was shown (at most five). */
  shown: z.number().int().positive(),
});
export type AdviceView = z.infer<typeof AdviceView>;

/** Kept as an answer's reason when the person accepted an AI suggestion instead of judging it. */
export const ACCEPTED_SUGGESTION = 'AI suggestion you accepted';
/** Open-ended answers a person marks themselves before an AI may suggest marks for the rest. */
export const JUDGE_MIN_MARKED = 3;

/** Ask a model from a finished run to suggest marks for open-ended answers. */
export const JudgeBody = z.object({
  providerId: z.string().min(1).max(100),
  modelKey: z.string().min(1).max(300),
  /** What makes an answer good, in the person's words. */
  criteria: z.string().trim().min(1).max(1000),
});

export const JudgeView = z.object({
  displayName: z.string(),
  costUsd: Usd,
  /** Answers the person had marked themselves that the model also judged, without being told. */
  compared: z.number().int().positive(),
  agreed: z.number().int().nonnegative(),
  suggestions: z.array(z.object({ resultId: z.uuid(), pass: z.boolean(), why: z.string() })),
});
export type JudgeView = z.infer<typeof JudgeView>;

/** Mark one answer; `suggested` when the person accepted an AI's suggestion. */
export const ReviewBody = z.object({
  humanPass: z.boolean().nullable(),
  suggested: z.boolean().default(false),
});

/** One earlier test, for the list of tests so far. */
export const ProofRunBrief = z.object({
  id: z.uuid(),
  status: RunStatus,
  spentUsd: z.string(),
  createdAt: z.iso.datetime(),
  cases: z.number().int(),
  models: z.array(
    z.object({
      providerId: z.string(),
      modelKey: z.string(),
      displayName: z.string(),
      passed: z.number().int(),
      needsReview: z.number().int(),
    }),
  ),
});
export type ProofRunBrief = z.infer<typeof ProofRunBrief>;
