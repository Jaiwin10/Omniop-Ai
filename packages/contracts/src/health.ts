import { z } from 'zod';

/**
 * Outcome of one dependency check (database, extension, queue…). `detail` never carries raw errors.
 * In production the public readiness answer carries only `status` (KI-14).
 */
export const CheckResult = z.object({
  status: z.enum(['pass', 'fail']),
  latencyMs: z.number().nonnegative().optional(),
  detail: z.string().optional(),
});
export type CheckResult = z.infer<typeof CheckResult>;

export const LivenessResponse = z.object({
  status: z.literal('ok'),
  service: z.string().min(1),
  version: z.string().min(1),
  time: z.iso.datetime(),
});
export type LivenessResponse = z.infer<typeof LivenessResponse>;

export const ReadinessResponse = z.object({
  status: z.enum(['ready', 'not_ready']),
  checks: z.record(z.string(), CheckResult),
});
export type ReadinessResponse = z.infer<typeof ReadinessResponse>;
