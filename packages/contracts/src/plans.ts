import { z } from 'zod';

export const PlanLimits = z.object({
  /** Projects a workspace can have at once. */
  projects: z.number().int().min(1),
  /** "Design architecture options" runs per UTC day. */
  designsPerDay: z.number().int().min(1),
  /** ProofLab test runs per UTC day (on the person's own key). */
  proofRunsPerDay: z.number().int().min(1),
  /** Handoff versions per UTC day. */
  handoffsPerDay: z.number().int().min(1),
});
export type PlanLimits = z.infer<typeof PlanLimits>;
export type Plan = { name: string; limits: PlanLimits };

/**
 * Plans and what they include. During the private beta there is one free plan; its limits are
 * product decisions (fair use and cost safety), not market facts. No plan charges anyone yet.
 */
export const PLANS = {
  beta: {
    name: 'Private beta',
    limits: { projects: 25, designsPerDay: 50, proofRunsPerDay: 20, handoffsPerDay: 20 },
  },
} as const satisfies Record<string, Plan>;
export type PlanId = keyof typeof PLANS;
export type Plans = Record<string, Plan>;
