import { z } from 'zod';
import { ResolvedField } from './registry';

const flag = z.enum(['true', 'false']).transform((value) => value === 'true');
const amount = z.coerce.number().nonnegative().max(1_000_000);

/** Explorer filters. Numeric filters use resolved values; disputed or unknown ones are hidden and counted. */
export const ExploreQuery = z.object({
  q: z.string().trim().max(100).optional(),
  provider: z.string().trim().max(100).optional(),
  maxInputPrice: amount.optional(),
  maxOutputPrice: amount.optional(),
  minContext: z.coerce.number().int().nonnegative().max(100_000_000).optional(),
  inputModality: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{1,20}$/)
    .optional(),
  toolCall: flag.optional(),
  reasoning: flag.optional(),
  openWeights: flag.optional(),
  includeRetired: flag.optional(),
  /** Hide listings whose input and output prices are both USD 0 (free tiers, often resold or limited). */
  excludeFree: flag.optional(),
  /** Only listings sold by the company that made the model (from models.dev's maker ids). */
  directOnly: flag.optional(),
  sort: z
    .enum(['name', 'input_price', 'output_price', 'context_window', 'release_date'])
    .default('name'),
  dir: z.enum(['asc', 'desc']).default('asc'),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
export type ExploreQuery = z.infer<typeof ExploreQuery>;

export const ModelSummary = z.object({
  providerId: z.string(),
  providerName: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  fields: z.record(z.string(), ResolvedField),
});
export type ModelSummary = z.infer<typeof ModelSummary>;

export const ModelList = z.object({
  models: z.array(ModelSummary),
  total: z.number().int(),
  hidden: z.array(z.object({ field: z.string(), count: z.number().int() })),
  /** With `excludeFree`: how many free listings matched otherwise and were left out. */
  freeHidden: z.number().int().optional(),
});
export type ModelList = z.infer<typeof ModelList>;

export const ModelHistoryEntry = z.object({
  field: z.string(),
  sourceId: z.string(),
  sourceName: z.string(),
  value: z.string(),
  firstSeenAt: z.iso.datetime(),
  lastConfirmedAt: z.iso.datetime(),
});

export const ModelDetail = z.object({
  model: ModelSummary,
  history: z.array(ModelHistoryEntry),
  openDisputes: z.array(z.string()),
});
export type ModelDetail = z.infer<typeof ModelDetail>;

export const CompareQuery = z.object({
  m: z.union([z.string(), z.array(z.string())]).transform((value) => [value].flat()),
});
export const ModelComparison = z.object({ models: z.array(ModelDetail) });

/** What checking code needs to know about a model it names. Public facts, nothing else. */
export const FoundModel = z.object({
  providerId: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  inputPerM: z.string().optional(),
  outputPerM: z.string().optional(),
  deprecated: z.boolean().optional(),
  retirementDate: z.string().optional(),
  /** Who gives the retirement facts, and when they last confirmed them. */
  source: z.string().optional(),
  confirmedAt: z.iso.datetime().optional(),
});
export type FoundModel = z.infer<typeof FoundModel>;

export const FIND_MODELS_MAX = 50;
export const FindModelsQuery = z.object({
  name: z
    .union([z.string(), z.array(z.string())])
    .transform((value) => [value].flat())
    .pipe(z.array(z.string().trim().min(1).max(200)).min(1).max(FIND_MODELS_MAX)),
});
/** Each name as it was asked, with its facts; `null` when the catalogue does not know it. */
export const FoundModels = z.object({ models: z.record(z.string(), FoundModel.nullable()) });
export type FoundModels = z.infer<typeof FoundModels>;
