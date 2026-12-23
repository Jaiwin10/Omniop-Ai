import { z } from 'zod';

/** How something usually is, and how it is in a bad month. */
const range = (min: number, max: number) =>
  z
    .object({ usual: z.number().min(min).max(max), worst: z.number().min(min).max(max) })
    .refine((r) => r.worst >= r.usual, 'the bad month cannot be better than the usual one');
export type TwinRange = { usual: number; worst: number };

/** The behaviours that move a bill, each with the values it may take. */
export const TWIN_LIMITS = {
  demandPercent: { min: 1, max: 10_000 },
  messages: { min: 1, max: 200 },
  steps: { min: 1, max: 100 },
  redoPercent: { min: 0, max: 90 },
  lengthPercent: { min: 10, max: 1_000 },
  stuckPer10k: { min: 0, max: 1_000 },
  heavyPercent: { min: 0, max: 100 },
} as const;
export type TwinFactor = keyof typeof TWIN_LIMITS;
export const TWIN_FACTORS = Object.keys(TWIN_LIMITS) as TwinFactor[];

const factor = (id: TwinFactor) => range(TWIN_LIMITS[id].min, TWIN_LIMITS[id].max);

/** Limits a developer can build in. An absent limit is switched off. */
export const TwinGuards = z.object({
  /** The most model calls one use may make. */
  maxSteps: z.number().int().min(1).max(100).optional(),
  /** How many times one call may be asked again. */
  maxRedo: z.number().int().min(0).max(10).optional(),
  /** How many earlier messages are sent along. */
  maxHistory: z.number().int().min(0).max(200).optional(),
  /** Share of repeated text the provider reuses from its cache. */
  cachePercent: z.number().int().min(1).max(100).optional(),
  /** The longest answer a model may write, in tokens. */
  maxAnswerTokens: z.number().int().min(16).max(200_000).optional(),
  /** The most uses one person gets in a day. */
  dailyUses: z.number().int().min(1).max(100_000).optional(),
  /** Calls stop for the month once this much is spent, in US dollars. */
  monthlyCapUsd: z.number().min(0.01).max(100_000_000).optional(),
});
export type TwinGuards = z.infer<typeof TwinGuards>;
export type TwinGuard = keyof TwinGuards;

/** A provider's own limits for the person's account, as they typed them. */
export const RateLimit = z.object({
  requestsPerMinute: z.number().int().min(1).max(1_000_000_000).optional(),
  tokensPerMinute: z.number().int().min(1).max(1_000_000_000_000).optional(),
});
export type RateLimit = z.infer<typeof RateLimit>;

export const TwinInputs = z.object({
  /** Uses in a month, as a percentage of the plan's. */
  demandPercent: factor('demandPercent'),
  /** Messages in one conversation (chat parts only). */
  messages: factor('messages'),
  /** Model calls the app makes to finish one use (chat and coding parts only). */
  steps: factor('steps'),
  /** Calls whose answer is unusable and is paid for again. */
  redoPercent: factor('redoPercent'),
  /** Length of what is sent and written, as a percentage of the plan's. */
  lengthPercent: factor('lengthPercent'),
  /** Uses in every 10,000 that go round in circles until something stops them. */
  stuckPer10k: factor('stuckPer10k'),
  /** People who use it far more than planned. */
  heavyPercent: factor('heavyPercent'),
  /** Growth in people each month, for the 12-month view. */
  growthPercent: range(-50, 300),
  /** Share of a day's use that falls in its busiest hour. */
  peakHourPercent: z.number().min(5).max(100),
  guards: TwinGuards,
  limits: z.record(z.string().min(1).max(100), RateLimit),
});
export type TwinInputs = z.infer<typeof TwinInputs>;

export const TwinView = z.object({
  inputs: TwinInputs,
  /** False while these are only Omniop's starting assumptions. */
  saved: z.boolean(),
  /** Uses per person per month from the brief, or the plan's stated assumption. */
  usesPerPerson: z.number().int().min(1),
});
export type TwinView = z.infer<typeof TwinView>;

/**
 * Assumptions behind every simulated month that people see but do not edit. Starting points chosen
 * by Omniop, not measurements.
 */
export const TWIN_ASSUMPTIONS = {
  /** Tokens in one earlier chat message (about 75 words); earlier answers count at full length. */
  messageTokens: 100,
  /** Tokens each step adds for the next one to read: what a tool was asked and what it returned. */
  stepTokens: 500,
  /** Tokens written to ask for a tool. */
  stepWritten: 100,
  /** Share of each call's own input that is the same every time (instructions). */
  fixedPercent: 60,
  /** How many times the planned use a heavy user makes. */
  heavyTimes: 20,
  /** Steps a stuck use makes when nothing limits it. */
  stuckSteps: 50,
} as const;

/** Where a stress test starts. `usesTools`: the project connects to other systems. */
export function startingTwin(facts: { usesTools: boolean }): TwinInputs {
  return {
    demandPercent: { usual: 100, worst: 200 },
    messages: { usual: 4, worst: 12 },
    steps: facts.usesTools ? { usual: 3, worst: 10 } : { usual: 1, worst: 1 },
    redoPercent: { usual: 2, worst: 15 },
    lengthPercent: { usual: 100, worst: 200 },
    stuckPer10k: facts.usesTools ? { usual: 0, worst: 20 } : { usual: 0, worst: 0 },
    heavyPercent: { usual: 0, worst: 2 },
    growthPercent: { usual: 10, worst: 25 },
    peakHourPercent: 15,
    guards: {},
    limits: {},
  };
}
