import { z } from 'zod';

const Usd = z.string().regex(/^\d+\.\d{9}$/);

/** This month's AI spend against the hard cap (UTC calendar month). */
export const SpendSummary = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  capUsd: Usd,
  /** Settled calls at their actual cost. */
  spentUsd: Usd,
  /** Calls in flight, at their reserved worst case. */
  reservedUsd: Usd,
  paused: z.boolean(),
  byDay: z.array(z.object({ day: z.string(), usd: Usd })),
  byModel: z.array(z.object({ model: z.string(), usd: Usd, calls: z.number().int() })),
});
export type SpendSummary = z.infer<typeof SpendSummary>;

export const PauseRequest = z.object({ paused: z.boolean() });
