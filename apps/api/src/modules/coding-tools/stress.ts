import { type Setup, stressTest, suggestLimits } from '@omniop/chronotwin';
import {
  startingTwin,
  TWIN_LIMITS,
  type TwinFactor,
  TwinGuards,
  TwinInputs,
} from '@omniop/contracts';
import type { ToolSpec } from '@omniop/providers';
import { z } from 'zod';
import { type CatalogLookups, usablePrice } from '../chat/tools';

const whole = (max: number) => z.number().int().positive().max(max);
const Behaviour = z.union([
  z.number(),
  z.object({ usual: z.number(), worst: z.number() }).strict(),
]);
const Args = z
  .object({
    provider: z.string().trim().min(1).max(100),
    model: z.string().trim().min(1).max(200),
    requestsPerMonth: whole(1_000_000_000),
    inputTokensPerRequest: whole(10_000_000),
    outputTokensPerRequest: whole(10_000_000),
    usesPerPersonPerMonth: whole(100_000).default(20),
    messagesPerConversation: Behaviour.optional(),
    modelCallsPerRequest: Behaviour.optional(),
    redoPercent: Behaviour.optional(),
    monthlyBudgetUsd: z.number().positive().max(100_000_000).optional(),
    limits: TwinGuards.strict().optional(),
  })
  .strict();

const behaviour = (description: string, { min, max }: { min: number; max: number }) => ({
  description: `${description} A number, or {"usual": n, "worst": n}. From ${min} to ${max}.`,
});

export const STRESS_TOOL: ToolSpec = {
  name: 'stress_test_cost',
  description:
    "ChronoTwin: play an AI feature through 10,000 possible months before it is built. Returns a normal month, a bad one (1 in 10) and a very bad one (1 in 100), what pushes the bill up, and which limits to build in with what each saves. Use it before writing an agent loop, a chat that resends its history, or a retry. The behaviours are the person's assumptions or Omniop's starting ones, never measurements: say so.",
  parameters: {
    type: 'object',
    properties: {
      provider: { type: 'string', description: 'Provider id as search_models returns it.' },
      model: { type: 'string', description: 'Model id as search_models returns it.' },
      requestsPerMonth: { type: 'integer', description: 'Uses a month across everyone.' },
      inputTokensPerRequest: { type: 'integer', description: 'Tokens sent in one clean call.' },
      outputTokensPerRequest: { type: 'integer', description: 'Tokens written in one clean call.' },
      usesPerPersonPerMonth: { type: 'integer', description: 'Default 20.' },
      messagesPerConversation: behaviour(
        'Messages in one conversation, when earlier ones are sent again. Leave out for a single question and answer.',
        TWIN_LIMITS.messages,
      ),
      modelCallsPerRequest: behaviour(
        'Model calls needed to finish one use, for an agent that uses tools. Leave out for one call.',
        TWIN_LIMITS.steps,
      ),
      redoPercent: behaviour(
        'Share of answers asked for again because they were unusable.',
        TWIN_LIMITS.redoPercent,
      ),
      monthlyBudgetUsd: { type: 'number' },
      limits: {
        type: 'object',
        description: 'Limits already built in.',
        properties: {
          maxSteps: { type: 'integer', description: 'Most model calls in one use.' },
          maxRedo: { type: 'integer', description: 'Most times one call is asked again.' },
          maxHistory: { type: 'integer', description: 'Most earlier messages sent along.' },
          cachePercent: {
            type: 'integer',
            description: 'Share of repeated text the provider serves from its cache.',
          },
          maxAnswerTokens: { type: 'integer' },
          dailyUses: { type: 'integer', description: 'Most uses a day for one person.' },
          monthlyCapUsd: { type: 'number', description: 'Calls stop once this is spent.' },
        },
      },
    },
    required: [
      'provider',
      'model',
      'requestsPerMonth',
      'inputTokensPerRequest',
      'outputTokensPerRequest',
    ],
  },
};

const NAMES: Record<TwinFactor, string> = {
  demandPercent: 'more use than planned',
  messages: 'long conversations sent again with every message',
  steps: 'more model calls to finish one use',
  redoPercent: 'answers asked for again',
  lengthPercent: 'longer text in and out',
  stuckPer10k: 'uses stuck in a loop',
  heavyPercent: 'a few people using it 20 times more than planned',
};

/** Runs the stress test for a coding tool, on catalogue prices. The arguments are untrusted. */
export async function runStressTool(lookups: CatalogLookups, raw: unknown): Promise<object> {
  const args = Args.safeParse(raw);
  if (!args.success) {
    const issue = args.error.issues[0];
    return { error: `Those arguments are not valid: ${issue?.path.join('.')} ${issue?.message}.` };
  }
  const a = args.data;
  const found = await lookups.detail(a.provider, a.model);
  if (!found) return { error: 'No such model in the catalogue; look it up with search_models.' };
  const input = usablePrice(found.model.fields, 'input_price');
  if (input.error !== undefined) return { error: input.error };
  const output = usablePrice(found.model.fields, 'output_price');
  if (output.error !== undefined) return { error: output.error };
  const cached = found.model.fields.cache_read_price;

  const start = startingTwin({ usesTools: a.modelCallsPerRequest !== undefined });
  const range = (value: z.infer<typeof Behaviour> | undefined, otherwise: number) =>
    typeof value === 'object' ? value : { usual: value ?? otherwise, worst: value ?? otherwise };
  const inputs = TwinInputs.safeParse({
    ...start,
    messages: range(a.messagesPerConversation, 1),
    steps: range(a.modelCallsPerRequest, 1),
    ...(a.redoPercent === undefined ? {} : { redoPercent: range(a.redoPercent, 0) }),
    guards: a.limits ?? {},
  });
  if (!inputs.success) {
    const issue = inputs.error.issues[0];
    return { error: `That behaviour is out of range: ${issue?.path.join('.')} ${issue?.message}.` };
  }
  const setup: Setup = {
    usesPerPerson: a.usesPerPersonPerMonth,
    inputs: inputs.data,
    parts: [
      {
        id: 'feature',
        name: 'Feature',
        // The one kind of part that can both converse and work in steps; each stays at one
        // unless the arguments say otherwise.
        capability: 'chat_assistant',
        callsPerMonth: a.requestsPerMonth,
        tokensIn: a.inputTokensPerRequest,
        tokensOut: a.outputTokensPerRequest,
        model: {
          providerId: found.model.providerId,
          modelKey: found.model.modelKey,
          displayName: found.model.displayName,
          inputPerM: input.value,
          outputPerM: output.value,
          ...(cached?.value && cached.status !== 'disputed'
            ? { cachedInputPerM: cached.value }
            : {}),
        },
      },
    ],
  };
  const cents = (amount: string) => Number(amount).toFixed(2);
  const result = stressTest({ ...setup, budgetUsd: a.monthlyBudgetUsd });
  return {
    provider: found.model.providerId,
    model: found.model.modelKey,
    perMonthUsd: {
      asPlanned: cents(result.planUsd),
      normalMonth: cents(result.normalUsd),
      badMonthOneInTen: cents(result.badUsd),
      veryBadMonthOneInAHundred: cents(result.veryBadUsd),
      everythingWrongAtOnce: cents(result.ceilingUsd),
    },
    ...(result.overBudgetPercent === null
      ? {}
      : { monthsOverBudgetPercent: result.overBudgetPercent }),
    whatPushesItUp: result.drivers.map((d) => ({
      cause: NAMES[d.factor],
      addsUsd: cents(d.extraUsd),
    })),
    limitsToBuildIn: suggestLimits(setup).map((l) => ({
      limit: l.guard,
      value: l.value,
      alreadyOn: l.on,
      savesInABadMonthUsd: cents(l.savesUsd),
    })),
    assumed: inputs.data,
    note: "From list prices and the assumed behaviour, which is the person's or Omniop's starting point and not a measurement. Writing to a provider's cache may cost extra and is not included.",
  };
}
