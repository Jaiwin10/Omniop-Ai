import type { ExploreQuery, ModelDetail, ModelList, ResolvedField } from '@omniop/contracts';
import type { ToolCall, ToolSpec } from '@omniop/providers';
import { ADMIN_SOURCE, CATALOG_SOURCES } from '@omniop/registry';
import { costNano, fromNano } from '@omniop/spend';
import { z } from 'zod';

/**
 * Tools that let the chat look things up in Omniop's model catalogue instead of answering from
 * memory. Everything the model receives is a catalogue fact with its status and sources, or a
 * calculation from such facts; the model's arguments are untrusted and validated here.
 */

/** The largest tool result sent back to the model (it is also counted in the spend bound). */
export const TOOL_RESULT_MAX_BYTES = 12_000;
const SEARCH_LIMIT = 10;
/** Facts shown per model in search results; `get_model` shows all of them. */
const SEARCH_FIELDS = [
  'input_price',
  'output_price',
  'context_window',
  'input_modalities',
  'tool_call',
  'reasoning',
  'open_weights',
  'release_date',
  'maker',
] as const;
const PRICES = 'USD per 1 million tokens';

const SOURCE_NAMES = new Map(
  [...CATALOG_SOURCES, ADMIN_SOURCE].map((source) => [source.id, source.name]),
);

const SORTS = ['input_price', 'output_price', 'context_window', 'release_date', 'name'] as const;
const MODALITIES = ['text', 'image', 'audio', 'video', 'pdf'] as const;

const SearchArgs = z.object({
  query: z.string().trim().max(100).optional(),
  provider: z.string().trim().max(100).optional(),
  maxInputPrice: z.number().nonnegative().max(1_000_000).optional(),
  maxOutputPrice: z.number().nonnegative().max(1_000_000).optional(),
  minContext: z.number().int().nonnegative().max(100_000_000).optional(),
  inputModality: z.enum(MODALITIES).optional(),
  toolCall: z.boolean().optional(),
  reasoning: z.boolean().optional(),
  openWeights: z.boolean().optional(),
  includeFree: z.boolean().optional(),
  directOnly: z.boolean().optional(),
  sort: z.enum(SORTS).optional(),
  descending: z.boolean().optional(),
  limit: z.number().int().min(1).optional(),
});

const ModelArgs = z.object({
  provider: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(200),
});

const volume = (max: number) => z.number().int().nonnegative().max(max);
const CostArgs = ModelArgs.extend({
  requestsPerMonth: volume(1_000_000_000),
  inputTokensPerRequest: volume(10_000_000),
  outputTokensPerRequest: volume(10_000_000),
});

export const CATALOG_TOOLS: ToolSpec[] = [
  {
    name: 'search_models',
    description:
      "Search Omniop's catalogue of AI models (refreshed daily from public sources). Returns matching models with prices (USD per 1M tokens), context window and abilities, each with its status and sources. Use it before naming, comparing or recommending models.",
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Part of a model name or id, e.g. "flash".' },
        provider: { type: 'string', description: 'Provider id, e.g. google, openai, anthropic.' },
        maxInputPrice: { type: 'number', description: 'Highest input price, USD per 1M tokens.' },
        maxOutputPrice: { type: 'number', description: 'Highest output price, USD per 1M tokens.' },
        minContext: { type: 'integer', description: 'Smallest context window, in tokens.' },
        inputModality: { type: 'string', enum: [...MODALITIES] },
        toolCall: { type: 'boolean', description: 'Only models that can call tools.' },
        reasoning: { type: 'boolean', description: 'Only reasoning models.' },
        openWeights: { type: 'boolean', description: 'Only models with open weights.' },
        directOnly: {
          type: 'boolean',
          description:
            "Only listings sold by the company that made the model (e.g. Google's own Gemini, not a reseller's copy). Use it when someone wants a provider they can rely on.",
        },
        includeFree: {
          type: 'boolean',
          description:
            'Also show free (USD 0) listings, which are often limited or promotional tiers resold by third parties. Off by default.',
        },
        sort: { type: 'string', enum: [...SORTS] },
        descending: { type: 'boolean' },
        limit: { type: 'integer', description: `At most ${SEARCH_LIMIT}.` },
      },
    },
  },
  {
    name: 'get_model',
    description:
      'Every catalogue fact about one model (prices, limits, abilities, dates), each with its status and sources, and any open disputes between sources.',
    parameters: {
      type: 'object',
      properties: {
        provider: { type: 'string', description: 'Provider id as search_models returns it.' },
        model: { type: 'string', description: 'Model id as search_models returns it.' },
      },
      required: ['provider', 'model'],
    },
  },
  {
    name: 'estimate_cost',
    description:
      "Work out exactly what one model's calls cost per request and per month from its catalogue prices. Use it for any cost figure instead of doing the arithmetic yourself.",
    parameters: {
      type: 'object',
      properties: {
        provider: { type: 'string' },
        model: { type: 'string' },
        requestsPerMonth: { type: 'integer' },
        inputTokensPerRequest: { type: 'integer' },
        outputTokensPerRequest: { type: 'integer' },
      },
      required: [
        'provider',
        'model',
        'requestsPerMonth',
        'inputTokensPerRequest',
        'outputTokensPerRequest',
      ],
    },
  },
];

/** A fact as the model sees it: value, how sure Omniop is, and who said it when. */
function factView(fact: ResolvedField) {
  return {
    value: fact.value,
    status: fact.status,
    ...(fact.stale ? { stale: true } : {}),
    sources: fact.sources.map((source) => ({
      source: SOURCE_NAMES.get(source.sourceId) ?? source.sourceId,
      checked: source.lastConfirmedAt.slice(0, 10),
    })),
  };
}

function factsOf(fields: Record<string, ResolvedField>, only?: readonly string[]) {
  const facts: Record<string, ReturnType<typeof factView>> = {};
  for (const name of only ?? Object.keys(fields)) {
    const fact = fields[name];
    if (fact) facts[name] = factView(fact);
  }
  return facts;
}

const PRICE_NAMES = { input_price: 'input price', output_price: 'output price' } as const;

/** A price safe to calculate with, or why not. */
function usablePrice(fields: Record<string, ResolvedField>, name: keyof typeof PRICE_NAMES) {
  const fact = fields[name];
  if (!fact || fact.value === null || fact.status === 'unknown') {
    return { error: `Its ${PRICE_NAMES[name]} is unknown in the catalogue.` };
  }
  if (fact.status === 'disputed') {
    return {
      error: `Its ${PRICE_NAMES[name]} is disputed: the sources disagree, so no estimate is given.`,
    };
  }
  return { value: fact.value };
}

/** Nano-dollars as USD with `places` decimals, rounded up. */
function usd(nano: bigint, places: number): string {
  const step = 10n ** BigInt(9 - places);
  const rounded = ((nano + step - 1n) / step) * step;
  const [whole, fraction = ''] = fromNano(rounded).split('.');
  return `${whole}.${fraction.slice(0, places)}`;
}

const NOT_FOUND = {
  error:
    'That model is not in the catalogue. Use search_models to find the exact provider and model ids.',
};

export type CatalogLookups = {
  explore: (query: ExploreQuery) => Promise<ModelList>;
  detail: (provider: string, model: string) => Promise<ModelDetail | null>;
};

/** Runs one tool call and returns its result as JSON text, never throwing. */
export function createCatalogTools(lookups: CatalogLookups) {
  async function search(raw: unknown) {
    const args = SearchArgs.safeParse(raw);
    if (!args.success) return { error: 'Those search arguments are not valid.' };
    const a = args.data;
    const list = await lookups.explore({
      ...(a.query ? { q: a.query } : {}),
      ...(a.provider ? { provider: a.provider } : {}),
      ...(a.maxInputPrice === undefined ? {} : { maxInputPrice: a.maxInputPrice }),
      ...(a.maxOutputPrice === undefined ? {} : { maxOutputPrice: a.maxOutputPrice }),
      ...(a.minContext === undefined ? {} : { minContext: a.minContext }),
      ...(a.inputModality ? { inputModality: a.inputModality } : {}),
      ...(a.toolCall === undefined ? {} : { toolCall: a.toolCall }),
      ...(a.reasoning === undefined ? {} : { reasoning: a.reasoning }),
      ...(a.openWeights === undefined ? {} : { openWeights: a.openWeights }),
      ...(a.includeFree ? {} : { excludeFree: true }),
      ...(a.directOnly ? { directOnly: true } : {}),
      sort: a.sort ?? 'name',
      dir: a.descending ? 'desc' : 'asc',
      limit: Math.min(a.limit ?? 8, SEARCH_LIMIT),
      offset: 0,
    });
    return {
      prices: PRICES,
      matching: list.total,
      shown: list.models.length,
      ...(list.hidden.length
        ? {
            notShown: list.hidden.map((h) => ({
              field: h.field,
              count: h.count,
              reason: 'its value is disputed between sources or unknown',
            })),
          }
        : {}),
      ...(list.freeHidden
        ? {
            freeListingsLeftOut: {
              count: list.freeHidden,
              note: 'Free (USD 0) listings, often limited or promotional tiers, were left out; search again with includeFree: true to see them.',
            },
          }
        : {}),
      models: list.models.map((m) => ({
        provider: m.providerId,
        model: m.modelKey,
        name: m.displayName,
        facts: factsOf(m.fields, SEARCH_FIELDS),
      })),
    };
  }

  async function model(raw: unknown) {
    const args = ModelArgs.safeParse(raw);
    if (!args.success) return { error: 'Those arguments are not valid: give provider and model.' };
    const found = await lookups.detail(args.data.provider, args.data.model);
    if (!found) return NOT_FOUND;
    return {
      prices: PRICES,
      provider: found.model.providerId,
      model: found.model.modelKey,
      name: found.model.displayName,
      facts: factsOf(found.model.fields),
      openDisputes: found.openDisputes,
    };
  }

  async function cost(raw: unknown) {
    const args = CostArgs.safeParse(raw);
    if (!args.success) {
      return {
        error: 'Those arguments are not valid: volumes must be whole, non-negative numbers.',
      };
    }
    const a = args.data;
    const found = await lookups.detail(a.provider, a.model);
    if (!found) return NOT_FOUND;
    const { fields } = found.model;
    const input = usablePrice(fields, 'input_price');
    if (input.error !== undefined) return { error: input.error };
    const output = usablePrice(fields, 'output_price');
    if (output.error !== undefined) return { error: output.error };
    const price = { inputPerM: input.value, outputPerM: output.value };
    const usage = (n: number) => ({
      inputTokens: a.inputTokensPerRequest * n,
      outputTokens: a.outputTokensPerRequest * n,
      cachedInputTokens: 0,
    });
    return {
      provider: found.model.providerId,
      model: found.model.modelKey,
      perRequestUsd: usd(costNano(price, usage(1)), 6),
      perMonthUsd: usd(costNano(price, usage(a.requestsPerMonth)), 2),
      pricesUsed: factsOf(fields, ['input_price', 'output_price']),
      note: 'Model calls only, at list prices, rounded up; no caching discounts, taxes, hosting or other services.',
    };
  }

  const RUN: Record<string, (args: unknown) => Promise<unknown>> = {
    search_models: search,
    get_model: model,
    estimate_cost: cost,
  };

  return async (call: ToolCall): Promise<string> => {
    const run = RUN[call.name];
    let result: unknown;
    if (!run) result = { error: `There is no tool called ${call.name}.` };
    else {
      try {
        result = await run(call.args);
      } catch {
        result = { error: 'The catalogue could not be read just now.' };
      }
    }
    const text = JSON.stringify(result);
    return Buffer.byteLength(text) <= TOOL_RESULT_MAX_BYTES
      ? text
      : JSON.stringify({ error: 'That result was too large; narrow the search.' });
  };
}
