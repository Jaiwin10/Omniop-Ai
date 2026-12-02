import { z } from 'zod';

const timestamp = z.iso.datetime();

export const ResolvedField = z.object({
  value: z.string().nullable(),
  status: z.enum(['verified', 'agreed', 'single-source', 'disputed', 'unknown']),
  stale: z.boolean(),
  sources: z.array(
    z.object({
      sourceId: z.string(),
      value: z.string(),
      firstSeenAt: timestamp,
      lastConfirmedAt: timestamp,
    }),
  ),
});
export type ResolvedField = z.infer<typeof ResolvedField>;

export const OfferingView = z.object({
  id: z.uuid(),
  providerId: z.string(),
  providerName: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  disputed: z.boolean(),
  fields: z.record(z.string(), ResolvedField),
});
export type OfferingView = z.infer<typeof OfferingView>;

export const OfferingQuery = z.object({
  q: z.string().trim().max(100).optional(),
  provider: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(400).optional(),
});

export const OfferingList = z.object({
  offerings: z.array(OfferingView),
  nextCursor: z.string().nullable(),
});

export const RegistryRunView = z.object({
  id: z.uuid(),
  sourceId: z.string(),
  sourceName: z.string(),
  status: z.enum(['running', 'succeeded', 'failed']),
  startedAt: timestamp,
  finishedAt: timestamp.nullable(),
  counts: z.record(z.string(), z.number()).nullable(),
  error: z.string().nullable(),
});
export type RegistryRunView = z.infer<typeof RegistryRunView>;

export const RegistryRunList = z.object({
  latest: z.array(RegistryRunView),
  recent: z.array(RegistryRunView),
});

export const DisputeView = z.object({
  id: z.uuid(),
  offeringId: z.uuid(),
  providerId: z.string(),
  providerName: z.string(),
  modelKey: z.string(),
  displayName: z.string(),
  field: z.string(),
  values: z.array(z.object({ sourceId: z.string(), sourceName: z.string(), value: z.string() })),
  openedAt: timestamp,
  updatedAt: timestamp,
});
export type DisputeView = z.infer<typeof DisputeView>;

export const DisputeList = z.object({
  disputes: z.array(DisputeView),
  total: z.number().int(),
  byField: z.record(z.string(), z.number().int()),
});

export const DisputeQuery = z.object({
  field: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** An admin's answer: the value from an official page, and that page. */
export const ResolveDisputeRequest = z.object({
  value: z.string().trim().min(1).max(100),
  evidenceUrl: z.url({ protocol: /^https$/ }).max(2000),
  note: z.string().trim().max(500).optional(),
});
