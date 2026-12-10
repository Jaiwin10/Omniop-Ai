import { z } from 'zod';

const Usd = z.string().regex(/^\d+\.\d{9}$/);

/** What the catalog says about a model right now (or said when watching began). */
export const ModelFacts = z.object({
  offeringId: z.uuid(),
  providerId: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  /** False when the offering is no longer in the catalog. */
  present: z.boolean(),
  /** Null when no usable price exists (disputed or missing). */
  inputPerM: z.string().nullable(),
  outputPerM: z.string().nullable(),
  retirementDate: z.string().nullable(),
  deprecated: z.boolean(),
});
export type ModelFacts = z.infer<typeof ModelFacts>;

export const ChangeKind = z.enum([
  'price_up',
  'price_down',
  'price_unconfirmed',
  'retiring',
  'retired',
  'removed',
]);
export type ChangeKind = z.infer<typeof ChangeKind>;

export const Change = z.object({
  /** Stable per change: the same change found again has the same key. */
  key: z.string(),
  kind: ChangeKind,
  offeringId: z.uuid(),
  displayName: z.string(),
  field: z.enum(['input', 'output']).optional(),
  before: z.string().nullable().optional(),
  after: z.string().nullable().optional(),
});
export type Change = z.infer<typeof Change>;

export const CostImpact = z.object({
  beforeUsd: Usd,
  /** Null when any part's price after the change is unknown: never guessed. */
  afterUsd: Usd.nullable(),
  parts: z.array(
    z.object({
      componentId: z.string(),
      componentName: z.string(),
      beforeUsd: Usd,
      afterUsd: Usd.nullable(),
    }),
  ),
});
export type CostImpact = z.infer<typeof CostImpact>;

/** One alert as the project page shows it. */
export const WatchAlert = z.object({
  id: z.uuid(),
  change: Change,
  /** The option's parts that use the changed model. */
  components: z.array(z.string()),
  stillWorks: z.boolean(),
  /** What the option's own rule picks today for the first affected part, if anything. */
  todayPick: z
    .object({
      displayName: z.string(),
      providerId: z.string(),
      modelKey: z.string(),
      monthlyUsd: Usd.nullable(),
    })
    .nullable(),
  createdAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
});
export type WatchAlert = z.infer<typeof WatchAlert>;

export const WatchView = z.object({
  architectureId: z.uuid(),
  optionTitle: z.string(),
  watchedAt: z.iso.datetime(),
  checkedAt: z.iso.datetime().nullable(),
  /** Monthly cost of the watched option at baseline and at today's prices. */
  impact: CostImpact,
  alerts: z.array(WatchAlert),
});
export type WatchView = z.infer<typeof WatchView>;
