import { z } from 'zod';
import { Assumption, BlueprintOption } from './blueprint';
import { EconomicsInputs, ExchangeRates } from './economics';
import { Component, ProjectBrief } from './project';
import { ProofCase, ProofModelSummary } from './prooflab';
import { TwinInputs } from './twin';

const EvidenceField = z.object({
  value: z.string().nullable(),
  status: z.string(),
  sources: z.array(
    z.object({
      sourceName: z.string(),
      value: z.string(),
      lastConfirmedAt: z.iso.datetime(),
    }),
  ),
});

/** Everything a handoff version is generated from, frozen when the option is approved. */
export const HandoffSnapshot = z.object({
  version: z.number().int().min(1),
  approvedAt: z.iso.datetime(),
  approvedBy: z.string(),
  project: z.object({
    id: z.uuid(),
    title: z.string(),
    description: z.string(),
    briefVersion: z.number().int(),
  }),
  brief: ProjectBrief,
  components: z.array(Component),
  design: z.object({
    generation: z.number().int(),
    option: BlueprintOption,
    assumptions: z.array(Assumption),
  }),
  /** Catalog facts behind each chosen model, with sources and dates. */
  evidence: z.array(
    z.object({
      providerId: z.string(),
      modelKey: z.string(),
      displayName: z.string(),
      fields: z.record(z.string(), EvidenceField),
    }),
  ),
  economics: z
    .object({
      inputs: EconomicsInputs,
      usesPerPerson: z.number().int(),
      saved: z.boolean(),
      /** Used when the figures are not in US dollars; null when no rate was known. */
      rates: ExchangeRates.nullable().optional(),
    })
    .nullable(),
  proof: z
    .object({
      finishedAt: z.iso.datetime().nullable(),
      cases: z.array(ProofCase),
      summary: z.array(ProofModelSummary),
    })
    .nullable(),
  /** The saved stress test and what it showed; absent when there was none, and in older packages. */
  stress: z
    .object({
      inputs: TwinInputs,
      months: z.number().int(),
      normalUsd: z.string(),
      badUsd: z.string(),
      veryBadUsd: z.string(),
    })
    .nullable()
    .optional(),
  watch: z
    .object({
      optionTitle: z.string(),
      openAlerts: z.number().int(),
      checkedAt: z.iso.datetime().nullable(),
    })
    .nullable(),
});
export type HandoffSnapshot = z.infer<typeof HandoffSnapshot>;

export const HandoffFile = z.object({ path: z.string(), title: z.string(), content: z.string() });
export type HandoffFile = z.infer<typeof HandoffFile>;

export const HandoffSummary = z.object({
  id: z.uuid(),
  version: z.number().int(),
  optionTitle: z.string(),
  approvedAt: z.iso.datetime(),
  approvedBy: z.string(),
});
export type HandoffSummary = z.infer<typeof HandoffSummary>;

export const HandoffView = HandoffSummary.extend({ files: z.array(HandoffFile) });
export type HandoffView = z.infer<typeof HandoffView>;
