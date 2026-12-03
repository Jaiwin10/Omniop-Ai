import { z } from 'zod';
import { CapabilityId, Verdict } from './project';

export const Profile = z.enum(['cheapest', 'balanced', 'capable', 'private']);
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
export const BlueprintView = z.object({
  generation: z.number().int(),
  briefVersion: z.number().int(),
  /** The brief has a newer version than the one these options were designed from. */
  briefChanged: z.boolean(),
  createdAt: z.iso.datetime(),
  assumptions: z.array(Assumption),
  options: z.array(BlueprintOption.extend({ id: z.uuid() })).min(1),
});
export type BlueprintView = z.infer<typeof BlueprintView>;
