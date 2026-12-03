import { z } from 'zod';

/** A USD amount a person types: whole dollars and at most two decimals, no sign or exponent. */
const Amount = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,2})?$/);
const Percent = z.number().min(0).max(100).multipleOf(0.01);

/**
 * The person's own business figures. Omniop has no sourced prices for hosting or payment
 * providers, so these start at zero ("not included") and are never guessed.
 */
export const EconomicsInputs = z.object({
  /** What each paying customer pays per month. */
  pricePerCustomer: Amount,
  /** Share of the people using it who pay. */
  payingPercent: Percent,
  /** The payment provider's percentage of each payment. */
  paymentFeePercent: Percent,
  /** The payment provider's fixed fee per payment. */
  paymentFeeFixed: Amount,
  /** Hosting, database and storage per month, counted once. */
  hostingMonthly: Amount,
  /** Every other monthly service (email, monitoring, …), counted once. */
  otherMonthly: Amount,
});
export type EconomicsInputs = z.infer<typeof EconomicsInputs>;

export const DEFAULT_ECONOMICS: EconomicsInputs = {
  pricePerCustomer: '0',
  payingPercent: 100,
  paymentFeePercent: 0,
  paymentFeeFixed: '0',
  hostingMonthly: '0',
  otherMonthly: '0',
};

/** What-ifs applied on top of the figures; never saved as facts. */
export const Scenario = z.object({
  usageMultiplier: z.number().int().min(1).max(10),
  aiPriceChangePercent: z.number().int().min(-90).max(300),
  cacheReusePercent: z.number().int().min(0).max(100),
});
export type Scenario = z.infer<typeof Scenario>;
export const BASE_SCENARIO: Scenario = {
  usageMultiplier: 1,
  aiPriceChangePercent: 0,
  cacheReusePercent: 0,
};

export const EconomicsView = z.object({
  inputs: EconomicsInputs,
  /** Uses per person per month from the brief, or the blueprint's stated assumption. */
  usesPerPerson: z.number().int().min(1),
  usesOrigin: z.enum(['stated', 'answered', 'edited', 'assumed']),
  saved: z.boolean(),
});
export type EconomicsView = z.infer<typeof EconomicsView>;
