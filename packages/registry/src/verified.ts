import { type Database, registryDisputes, registryOfferings } from '@omniop/db';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { SourceValue } from './disputes';
import { INTEGER_FIELDS, PRICE_FIELDS } from './fields';
import { canonicalValue, resolveDispute } from './read';

/**
 * A price a person checked on the provider's own page, kept in the repository so every
 * environment (including a fresh production database) settles the same disputes the same way.
 * `sourcesSeen` is what the catalog sources said when it was checked: if they move, the check
 * no longer applies and the dispute waits for a person again (ADR-045).
 */
export const VerifiedValueSchema = z
  .object({
    provider: z.string().min(1),
    model: z.string().min(1),
    field: z.enum([...PRICE_FIELDS, ...INTEGER_FIELDS] as [string, ...string[]]),
    value: z.string().regex(/^\d+(\.\d+)?$/),
    evidenceUrl: z.url({ protocol: /^https$/ }),
    checkedAt: z.iso.date(),
    note: z.string().min(1).max(500),
    sourcesSeen: z.array(z.object({ sourceId: z.string(), value: z.string() })).min(2),
  })
  .refine(
    (v) => {
      try {
        return canonicalValue(v.field, v.value) === v.value;
      } catch {
        return false;
      }
    },
    { path: ['value'] },
  );
export type VerifiedValue = z.infer<typeof VerifiedValueSchema>;

/** A check older than this is not applied any more: prices move, so it needs re-checking. */
export const VERIFIED_MAX_AGE_DAYS = 90;

export type VerificationPlan = 'apply' | 'no_open_dispute' | 'sources_changed' | 'too_old';

const sameSources = (a: readonly SourceValue[], b: readonly SourceValue[]) => {
  const key = (list: readonly SourceValue[]) =>
    list
      .map((s) => `${s.sourceId}=${s.value}`)
      .sort()
      .join('|');
  return key(a) === key(b);
};

/** Whether a checked value may settle the dispute as it stands now. */
export function planVerification(
  entry: VerifiedValue,
  openDisputeValues: readonly SourceValue[] | null,
  now: Date,
): VerificationPlan {
  const ageDays = (now.getTime() - Date.parse(`${entry.checkedAt}T00:00:00Z`)) / 86_400_000;
  if (ageDays > VERIFIED_MAX_AGE_DAYS) return 'too_old';
  if (!openDisputeValues) return 'no_open_dispute';
  return sameSources(entry.sourcesSeen, openDisputeValues) ? 'apply' : 'sources_changed';
}

export type VerificationReport = Record<VerificationPlan | 'unknown_model', number>;

/**
 * Settles open disputes with checked values (no person is recorded as the verifier; the note
 * names the check). Runs after each ingestion; counts only.
 */
export async function applyVerifiedValues(
  db: Database,
  entries: readonly VerifiedValue[],
  now: Date,
): Promise<VerificationReport> {
  const report: VerificationReport = {
    apply: 0,
    no_open_dispute: 0,
    sources_changed: 0,
    too_old: 0,
    unknown_model: 0,
  };
  for (const entry of entries) {
    const [offering] = await db
      .select({ id: registryOfferings.id })
      .from(registryOfferings)
      .where(
        and(
          eq(registryOfferings.providerId, entry.provider),
          eq(registryOfferings.modelKey, entry.model),
        ),
      );
    if (!offering) {
      report.unknown_model += 1;
      continue;
    }
    const [dispute] = await db
      .select({ id: registryDisputes.id, values: registryDisputes.values })
      .from(registryDisputes)
      .where(
        and(
          eq(registryDisputes.offeringId, offering.id),
          eq(registryDisputes.field, entry.field),
          eq(registryDisputes.status, 'open'),
        ),
      );
    const plan = planVerification(entry, dispute?.values ?? null, now);
    if (plan === 'apply' && dispute) {
      const outcome = await resolveDispute(db, {
        disputeId: dispute.id,
        value: entry.value,
        evidenceUrl: entry.evidenceUrl,
        note: `Checked on the official page on ${entry.checkedAt}. ${entry.note}`,
        userId: null,
        now,
      });
      if (outcome !== 'resolved') {
        report.no_open_dispute += 1;
        continue;
      }
    }
    report[plan] += 1;
  }
  return report;
}

const DEEPSEEK = 'https://api-docs.deepseek.com/quick_start/pricing';
const DEEPSEEK_NOTE =
  'Peak-hours price; off-peak hours cost half. Omniop plans with the peak price so forecasts are not too low.';
const DEEPSEEK_LEGACY =
  'Legacy name: the page says these requests are served by DeepSeek-V4.1-Flash-1017 and billed at the Flash price. ';
const DEEPINFRA_LIST =
  'List price. The page shows a temporary promotional discount with no end date; Omniop plans with the list price.';

const seen = (litellm: string, modelsDev: string) => [
  { sourceId: 'litellm', value: litellm },
  { sourceId: 'models-dev', value: modelsDev },
];

/**
 * Checked on 2026-12-10 against each provider's official pricing page (USD per million tokens).
 * Not settled on purpose: google/gemini-2.5-pro, shut down on 2026-12-01; its requests are now
 * served by gemini-3.8-flash at that model's price, which changes on 2027-01-01 (KI-71).
 */
export const VERIFIED_PRICES: readonly VerifiedValue[] = [
  ...(['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-flash-vision-exp'] as const).flatMap(
    (model) => {
      const note = (model === 'deepseek-flash' ? '' : DEEPSEEK_LEGACY) + DEEPSEEK_NOTE;
      return [
        { field: 'input_price', value: '0.3', seen: seen('0.3', '0.15') },
        { field: 'output_price', value: '1.2', seen: seen('1.2', '0.6') },
        { field: 'cache_read_price', value: '0.006', seen: seen('0.006', '0.003') },
      ].map((p) => ({
        provider: 'deepseek',
        model,
        field: p.field,
        value: p.value,
        evidenceUrl: DEEPSEEK,
        checkedAt: '2026-12-10',
        note,
        sourcesSeen: p.seen,
      }));
    },
  ),
  ...[
    { field: 'input_price', value: '1.32', seen: seen('1.32', '0.66') },
    { field: 'output_price', value: '3.96', seen: seen('3.96', '1.98') },
    { field: 'cache_read_price', value: '0.044', seen: seen('0.044', '0.022') },
  ].map((p) => ({
    provider: 'deepseek',
    model: 'deepseek-v4-pro',
    field: p.field,
    value: p.value,
    evidenceUrl: DEEPSEEK,
    checkedAt: '2026-12-10',
    note: DEEPSEEK_NOTE,
    sourcesSeen: p.seen,
  })),
  ...(
    [
      ['Qwen/Qwen3.8-27B', 'input_price', '0.2', seen('0.4', '0.15')],
      ['Qwen/Qwen3.8-27B', 'output_price', '2.5', seen('3', '1.875')],
      ['Qwen/Qwen3.8-27B', 'cache_read_price', '0.05', seen('0.04', '0.0375')],
      ['deepseek-ai/DeepSeek-V4.1-Flash-1017', 'input_price', '0.2', seen('0.14', '0.098')],
      ['deepseek-ai/DeepSeek-V4.1-Flash-1017', 'output_price', '0.6', seen('0.42', '0.294')],
      [
        'deepseek-ai/DeepSeek-V4.1-Flash-1017',
        'cache_read_price',
        '0.006',
        seen('0.0042', '0.00294'),
      ],
      ['zai-org/GLM-5.2', 'input_price', '0.75', seen('0.75', '0.5625')],
      ['zai-org/GLM-5.2', 'output_price', '2.4', seen('2.4', '1.8')],
      ['zai-org/GLM-5.2', 'cache_read_price', '0.14', seen('0.14', '0.105')],
    ] as const
  ).map(([model, field, value, sourcesSeen]) => ({
    provider: 'deepinfra',
    model,
    field,
    value,
    evidenceUrl: `https://deepinfra.com/${model}`,
    checkedAt: '2026-12-10',
    note: DEEPINFRA_LIST,
    sourcesSeen,
  })),
  {
    provider: 'deepinfra',
    model: 'nvidia/NVIDIA-Nemotron-3.5-Lightning',
    field: 'cache_read_price',
    value: '0.03',
    evidenceUrl: 'https://deepinfra.com/nvidia/NVIDIA-Nemotron-3.5-Lightning',
    checkedAt: '2026-12-10',
    note: 'Cached input price as shown on the model page; no promotion shown.',
    sourcesSeen: seen('0.04', '0.03'),
  },
  {
    provider: 'groq',
    model: 'openai/gpt-oss-120b',
    field: 'cache_read_price',
    value: '0.165',
    evidenceUrl: 'https://console.groq.com/docs/prompt-caching',
    checkedAt: '2026-12-10',
    note: 'The page gives a 50% discount for cached input tokens; the models page lists input at $0.33 per million (https://console.groq.com/docs/models).',
    sourcesSeen: seen('0.165', '0.17'),
  },
];

const GOOGLE_MODEL = (model: string) => `https://aistudio.google.com/docs/models/${model}`;
const GEMINI_4_NOTE =
  'Default limit for a normal request; the page says up to 1,048,576 with long decode, a separate mode.';
const google = (model: string, value: string, note: string, sourcesSeen: SourceValue[]) => ({
  provider: 'google',
  model,
  field: 'max_output_tokens',
  value,
  evidenceUrl: GOOGLE_MODEL(model),
  checkedAt: '2026-12-10',
  note,
  sourcesSeen,
});

/**
 * Token limits checked on 2026-12-10. Most providers state only the total context, not the
 * output or input limit, so most token-limit disputes have no official answer and stay open (KI-73).
 */
export const VERIFIED_LIMITS: readonly VerifiedValue[] = [
  google(
    'gemini-3.5-live-translate-preview',
    '65536',
    'Output token limit as stated on the model page.',
    seen('65536', '16384'),
  ),
  google(
    'gemini-4-argon',
    '65536',
    `${GEMINI_4_NOTE} Deprecated on the page.`,
    seen('1048576', '32768'),
  ),
  google('gemini-4-carbon', '65536', GEMINI_4_NOTE, seen('1048576', '32768')),
  google('gemini-4-hydrogen', '65536', GEMINI_4_NOTE, seen('1048576', '65536')),
  google('gemini-4-neon', '65536', GEMINI_4_NOTE, seen('1048576', '65536')),
  {
    provider: 'cerebras',
    model: 'qwen-3.8-27b',
    field: 'max_output_tokens',
    value: '40960',
    evidenceUrl: 'https://inference-docs.cerebras.ai/models/qwen-3.8-27b',
    checkedAt: '2026-12-10',
    note: 'Paid tiers; the free trial is limited to 32,768.',
    sourcesSeen: seen('32768', '40960'),
  },
];

/** Everything applied after each ingestion. */
export const VERIFIED_VALUES: readonly VerifiedValue[] = [...VERIFIED_PRICES, ...VERIFIED_LIMITS];
