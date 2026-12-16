import { z } from 'zod';
import { CapabilityId, Verdict } from './project';

/** How an option was chosen; `tested` is the model a person chose in ProofLab, from their own examples. */
export const Profile = z.enum(['tested', 'cheapest', 'balanced', 'capable', 'private']);
export type Profile = z.infer<typeof Profile>;

const Usd = z.string().regex(/^\d+\.\d{9}$/);

/** A number a cost estimate rests on, and where it came from. */
export const Assumption = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  origin: z.enum(['stated', 'answered', 'edited', 'assumed']),
});
export type Assumption = z.infer<typeof Assumption>;

export const ChosenModel = z.object({
  offeringId: z.uuid(),
  providerId: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  inputPerM: z.string(),
  outputPerM: z.string(),
  /** Absent when the registry lists no cached price, and in blueprints saved before Slice 8. */
  cachedInputPerM: z.string().optional(),
  stale: z.boolean(),
});

export const Choice = z.object({
  componentId: z.string(),
  capability: CapabilityId,
  componentName: z.string(),
  verdict: Verdict,
  kind: z.enum(['model', 'conventional', 'gap']),
  model: ChosenModel.nullable(),
  why: z.string(),
  callsPerMonth: z.number().int(),
  tokensInPerCall: z.number().int(),
  tokensOutPerCall: z.number().int(),
  monthlyUsd: Usd.nullable(),
});
export type Choice = z.infer<typeof Choice>;

export const GraphNode = z.object({
  key: z.string(),
  kind: z.enum(['app', 'component', 'model', 'provider']),
  label: z.string(),
  monthlyUsd: Usd.nullable(),
});
export const GraphEdge = z.object({
  from: z.string(),
  to: z.string(),
  kind: z.enum(['depends_on', 'calls', 'costs_through']),
});
export type GraphNode = z.infer<typeof GraphNode>;
export type GraphEdge = z.infer<typeof GraphEdge>;

export const BlueprintOption = z.object({
  profiles: z.array(Profile).min(1),
  title: z.string(),
  criterion: z.string(),
  choices: z.array(Choice),
  monthlyUsd: Usd,
  rangeUsd: z.object({ low: Usd, high: Usd }),
  notes: z.array(z.string()),
  graph: z.object({ nodes: z.array(GraphNode), edges: z.array(GraphEdge) }),
});
export type BlueprintOption = z.infer<typeof BlueprintOption>;

export const Blueprint = z.object({
  options: z.array(BlueprintOption).min(1),
  assumptions: z.array(Assumption),
});
export type Blueprint = z.infer<typeof Blueprint>;

/** A saved generation of options, as the project page shows it. */
/**
 * The person's budget in US dollars, through an official dated exchange rate (ECB) when it is in
 * another currency. Absent when there is no budget or no rate: then nothing is said about fit.
 */
export const BudgetView = z.object({
  amount: z.number(),
  currency: z.string(),
  usd: z.string().regex(/^\d+\.\d{2}$/),
  /** Plain words, e.g. "1 USD = 92.43 INR"; null for a USD budget. */
  rate: z.string().nullable(),
  rateDate: z.iso.date().nullable(),
  source: z.string().nullable(),
});
export type BudgetView = z.infer<typeof BudgetView>;

/** within: even the high estimate fits · may_exceed: the range crosses it · over: even the low one doesn't. */
export const BudgetFit = z.enum(['within', 'may_exceed', 'over']);
export type BudgetFit = z.infer<typeof BudgetFit>;

export const BlueprintView = z.object({
  generation: z.number().int(),
  briefVersion: z.number().int(),
  /** The brief has a newer version than the one these options were designed from. */
  briefChanged: z.boolean(),
  createdAt: z.iso.datetime(),
  assumptions: z.array(Assumption),
  budget: BudgetView.optional(),
  options: z
    .array(BlueprintOption.extend({ id: z.uuid(), budgetFit: BudgetFit.optional() }))
    .min(1),
});
export type BlueprintView = z.infer<typeof BlueprintView>;
