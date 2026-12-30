import {
  type ExploreQuery,
  type ModelDetail,
  type ModelList,
  type ResolvedField,
  TYPICAL_TOKENS,
} from '@omniop/contracts';
import type { ToolCall, ToolSpec } from '@omniop/providers';
import { ADMIN_SOURCE, BUDGET_CURRENCIES, CATALOG_SOURCES, type Rates } from '@omniop/registry';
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
  includeResellers: z.boolean().optional(),
  sort: z.enum(SORTS).optional(),
  descending: z.boolean().optional(),
  limit: z.number().int().min(1).optional(),
  usage: z.lazy(() => Usage).optional(),
});

const ModelArgs = z.object({
  provider: z.string().trim().min(1).max(100),
  model: z.string().trim().min(1).max(200),
});

const volume = (max: number) => z.number().int().nonnegative().max(max);
/** Kinds of call with a documented typical size (the plan page uses the same sizes). */
const TASKS = Object.keys(TYPICAL_TOKENS) as [string, ...string[]];
const Usage = z.object({
  requestsPerMonth: volume(1_000_000_000),
  inputTokensPerRequest: volume(10_000_000).optional(),
  outputTokensPerRequest: volume(10_000_000).optional(),
  task: z.enum(TASKS).optional(),
  currency: z.enum(BUDGET_CURRENCIES).optional(),
});
type UsageArgs = z.infer<typeof Usage>;
const CostArgs = ModelArgs.extend(Usage.shape);

/** The usage properties, shared by estimate_cost and search_models' usage. */
const USAGE_PROPERTIES: Record<string, unknown> = {
  requestsPerMonth: {
    type: 'integer',
    description:
      'Model calls a month across everyone, for example 500 people × 40 documents each = 20000.',
  },
  inputTokensPerRequest: {
    type: 'integer',
    description:
      "Tokens sent in one call, only if the person gave a size. Leave both sizes out otherwise: Omniop's typical size for the task is used and returned.",
  },
  outputTokensPerRequest: {
    type: 'integer',
    description: 'Tokens written back in one call, only if the person gave a size.',
  },
  task: {
    type: 'string',
    enum: TASKS,
    description:
      'What one call does, so the typical size fits when no size is given (default: chat_assistant, one chat message).',
  },
  currency: {
    type: 'string',
    enum: [...BUDGET_CURRENCIES],
    description:
      'Also give the monthly cost in this currency, at the official exchange rate Omniop stores (with its date and source). Never convert currencies yourself.',
  },
};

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
        includeResellers: {
          type: 'boolean',
          description:
            "Also show resellers' copies of models (other companies selling access to someone else's model, sometimes at unusual or promotional prices). Off by default: results come from the company that made each model, e.g. Google's own Gemini. Use it only when the person asks about resellers or other places to buy a model.",
        },
        includeFree: {
          type: 'boolean',
          description:
            'Also show free (USD 0) listings, which are often limited or promotional tiers resold by third parties. Off by default.',
        },
        sort: { type: 'string', enum: [...SORTS] },
        descending: { type: 'boolean' },
        limit: { type: 'integer', description: `At most ${SEARCH_LIMIT}.` },
        usage: {
          type: 'object',
          description:
            "The person's usage, whenever they have given it: each model then comes back with its exact monthly cost (costForThisUsage), so no cost needs working out.",
          properties: USAGE_PROPERTIES,
          required: ['requestsPerMonth'],
        },
      },
    },
  },
  {
    name: 'get_model',
    description:
      'Every catalogue fact about one model (prices, limits, abilities, dates), each with its status and sources, and any open disputes between sources. Not needed for prices or a cost: search_models already gives the prices, and estimate_cost works out costs.',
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
      "Work out exactly what one model's calls cost per request and per month from its catalogue prices. Use it for any cost figure instead of doing the arithmetic yourself. Call it straight away with the provider and model ids from search_models: get_model is not needed first. To compare several models, call it once per model in the same round.",
    parameters: {
      type: 'object',
      properties: {
        provider: { type: 'string' },
        model: { type: 'string' },
        ...USAGE_PROPERTIES,
      },
      required: ['provider', 'model', 'requestsPerMonth'],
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
export function usablePrice(fields: Record<string, ResolvedField>, name: keyof typeof PRICE_NAMES) {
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

/** Names of models for speech, live audio, embeddings or images rather than text answers. */
const SPECIAL =
  /(embed|tts|transcribe|realtime|audio|speech|whisper|image|imagen|banana|veo|lyria|live|robotics|diarize)/i;

/** One price is USD 0 and the other is not: incomplete data rather than a real price. */
function halfFree(fields: Record<string, ResolvedField>) {
  const zero = (name: string) => {
    const value = fields[name]?.value;
    return value !== null && value !== undefined && Number(value) === 0;
  };
  return zero('input_price') !== zero('output_price');
}

/** How many listings a name search reads before putting the closest names first. */
const RANK_POOL = 25;

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Exact name or id matches first, then names that start with the query, then the rest, each in
 * the catalogue's order: "Gemini 2.5 Flash" before its voice and audio variants.
 */
export function closestFirst<T extends { modelKey: string; displayName: string }>(
  models: T[],
  query: string,
): T[] {
  const q = squash(query);
  const rank = (m: T) => {
    const key = m.modelKey.split('/').at(-1) ?? '';
    const names = [squash(m.displayName), squash(m.modelKey), squash(key)];
    if (names.includes(q)) return 0;
    if (names.some((n) => n.startsWith(q))) return 1;
    return 2;
  };
  return models
    .map((m, i) => ({ m, i, r: rank(m) }))
    .sort((x, y) => x.r - y.r || x.i - y.i)
    .map(({ m }) => m);
}

const NOT_FOUND = {
  error:
    'That model is not in the catalogue. Use search_models to find the exact provider and model ids.',
};

export type CatalogLookups = {
  explore: (query: ExploreQuery) => Promise<ModelList>;
  detail: (provider: string, model: string) => Promise<ModelDetail | null>;
  /** The newest stored official exchange rates (absent or null: none known). */
  rates?: () => Promise<Rates | null>;
};

/**
 * A USD amount in another currency at a stored official rate, rounded up to 2 decimals, with the
 * rate and its date in words; null when the rate is unknown, so nothing is guessed (KI-109).
 */
export function inCurrency(usdAmount: string, currency: string, rates: Rates | null) {
  const usd = Number(rates?.perEur.USD);
  const local = Number(rates?.perEur[currency]);
  if (!rates || !(usd > 0) || !(local > 0)) return null;
  const perUsd = local / usd;
  return {
    currency,
    // Rounded up to the cent, after dropping floating-point noise (8.05 × 90 is 724.5000000001).
    perMonth: (Math.ceil(Number((Number(usdAmount) * perUsd * 100).toFixed(6))) / 100).toFixed(2),
    rate: `1 USD = ${perUsd.toFixed(4)} ${currency}`,
    rateDate: rates.date,
    source: rates.source,
  };
}

/** Runs one tool call and returns its result as JSON text, never throwing. */
type Sizes = { input: number; output: number; assumed?: string };

const RETIRED = new Set(['deprecated', 'retired']);

/** A listing's retirement facts when its own catalogue facts say it is retired, otherwise null. */
function retiredFacts(fields: Record<string, ResolvedField>) {
  const status = fields.status?.value;
  const date = fields.retirement_date?.value;
  const retired =
    (status !== null && status !== undefined && RETIRED.has(status)) ||
    (date !== null && date !== undefined && date <= new Date().toISOString().slice(0, 10));
  return retired ? factsOf(fields, ['retirement_date', 'status']) : null;
}

/**
 * The token sizes a cost uses: the person's own, or Omniop's typical size for the task, said to be
 * an assumption. Never left to the model: made-up sizes gave the same question costs twice apart.
 */
export function sizesFor(usage: UsageArgs): Sizes {
  const given = { input: usage.inputTokensPerRequest, output: usage.outputTokensPerRequest };
  if (given.input !== undefined && given.output !== undefined)
    return { input: given.input, output: given.output };
  const task = (usage.task ?? 'chat_assistant') as keyof typeof TYPICAL_TOKENS;
  const typical = TYPICAL_TOKENS[task] ?? { in: 1500, out: 400 };
  return {
    input: given.input ?? typical.in,
    output: given.output ?? typical.out,
    assumed: `Omniop's typical size for one ${task.replaceAll('_', ' ')} call (as on the plan page), since no size was given: say it is an assumption.`,
  };
}

export function createCatalogTools(lookups: CatalogLookups) {
  async function search(raw: unknown) {
    const args = SearchArgs.safeParse(raw);
    if (!args.success) return { error: 'Those search arguments are not valid.' };
    const a = args.data;
    const ranked = Boolean(a.query) && !a.sort;
    const rates = a.usage ? await ratesFor(a.usage) : null;
    const sizes = a.usage ? sizesFor(a.usage) : null;
    // Sorting by price, a listing with one price of USD 0 and the other not is incomplete data
    // (old or embedding-only listings), not a bargain: it is left out unless free ones are asked
    // for (KI-109: "cheap" came back as Perplexity listings with USD 0 input).
    const byPrice = !a.includeFree && (a.sort === 'input_price' || a.sort === 'output_price');
    const wanted = Math.min(a.limit ?? 8, SEARCH_LIMIT);
    const explore = (directOnly: boolean, includeRetired = false) =>
      lookups.explore({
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
        ...(directOnly ? { directOnly: true } : {}),
        ...(includeRetired ? { includeRetired: true } : {}),
        sort: a.sort ?? 'name',
        dir: a.descending ? 'desc' : 'asc',
        // A name search reads more, so the closest names can come first (KI-109).
        limit: ranked || byPrice ? RANK_POOL : wanted,
        offset: 0,
      });
    // The maker's own listing first (KI-109): resellers' copies, often at odd or promotional
    // prices, appear only when asked for or when the maker does not sell the model itself.
    const direct = a.includeResellers ? null : await explore(true);
    // When the maker sells nothing current under that name, a retired listing of the maker's
    // comes before resellers' copies: the answer is "the maker retired it", not a reseller's
    // price for a model its maker no longer supports (KI-109: DeepSeek V4 Flash).
    const makerRetired =
      direct && direct.total === 0 && a.query ? (await explore(true, true)).models : [];
    const all =
      (direct && direct.total > 0) || makerRetired.length > 0 ? null : await explore(false);
    const found = all ?? direct;
    if (!found) return { error: 'The catalogue could not be read just now.' };
    // Fine-tuned listings ("ft:…") are one customer's private copies, not models anyone can buy.
    // Speech, live, embedding and image models are left out unless asked for: seen live, a
    // WhatsApp bot was offered "Gemini 2.5 Flash TTS" as a current equivalent (KI-109).
    const special = SPECIAL.test(a.query ?? '') || a.inputModality !== undefined;
    const priced = found.models.filter(
      (m) =>
        !m.modelKey.startsWith('ft:') &&
        !(byPrice && halfFree(m.fields)) &&
        (special || !SPECIAL.test(m.modelKey)),
    );
    const models = (ranked ? closestFirst(priced, a.query ?? '') : priced).slice(0, wanted);
    const list = { ...found, models };
    // A name search also says which matching models are retired, so "that model was retired" can
    // be the answer instead of a guess (KI-109: Gemini 2.5 Flash retired on 1 Dec 2026).
    const current = new Set(found.models.map((m) => `${m.providerId}/${m.modelKey}`));
    const retired = !a.query
      ? []
      : makerRetired.length > 0
        ? makerRetired
        : (await explore(direct !== null && all === null, true)).models.filter(
            (m) => !current.has(`${m.providerId}/${m.modelKey}`),
          );
    const sellers = a.includeResellers
      ? 'Makers and resellers.'
      : makerRetired.length > 0
        ? "The company that made this model has retired it (see retiredOrDeprecatedLeftOut). Say so, and look up the same company's current models (search with its provider id) to suggest instead. Resellers may still sell copies: mention them only if the person asks."
        : all
          ? 'No listing from the company that made these models matched, so these are resellers: say so when you name them.'
          : "Each listing is from the company that made the model. Resellers' copies were left out; search with includeResellers: true only if the person asks for them.";
    return {
      prices: PRICES,
      sellers,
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
      ...(retired.length
        ? {
            retiredOrDeprecatedLeftOut: {
              models: closestFirst(retired, a.query ?? '')
                .slice(0, 5)
                .map((m) => ({
                  provider: m.providerId,
                  model: m.modelKey,
                  name: m.displayName,
                  facts: factsOf(m.fields, ['retirement_date', 'status']),
                })),
              note: "These matching models are retired or deprecated, so they were left out. If the person asked about one of them, say so plainly with the date, and suggest the same company's current model instead.",
            },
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
      ...(sizes
        ? {
            costNote:
              'costForThisUsage is exact for the usage given: model calls only, at list prices, rounded up; no caching discounts, taxes, hosting or other services. Quote it as it is.',
            tokensPerRequest: sizes,
          }
        : {}),
      models: await Promise.all(
        list.models.map(async (m) => ({
          provider: m.providerId,
          model: m.modelKey,
          name: m.displayName,
          facts: factsOf(m.fields, SEARCH_FIELDS),
          ...(a.usage && sizes
            ? { costForThisUsage: await costFor(m.fields, a.usage, sizes, rates) }
            : {}),
        })),
      ),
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

  /** The official rates, read only when a cost in another currency is asked for. */
  async function ratesFor(usage: UsageArgs) {
    return usage.currency && usage.currency !== 'USD' ? ((await lookups.rates?.()) ?? null) : null;
  }

  /** One model's cost for the person's usage, from its catalogue prices: never estimated. */
  async function costFor(
    fields: Record<string, ResolvedField>,
    a: UsageArgs,
    sizes: Sizes,
    rates: Rates | null,
  ): Promise<{ error: string } | Record<string, unknown>> {
    const input = usablePrice(fields, 'input_price');
    if (input.error !== undefined) return { error: input.error };
    const output = usablePrice(fields, 'output_price');
    if (output.error !== undefined) return { error: output.error };
    const price = { inputPerM: input.value, outputPerM: output.value };
    const usage = (n: number) => ({
      inputTokens: sizes.input * n,
      outputTokens: sizes.output * n,
      cachedInputTokens: 0,
    });
    const perMonthUsd = usd(costNano(price, usage(a.requestsPerMonth)), 2);
    const converted =
      a.currency && a.currency !== 'USD'
        ? (inCurrency(perMonthUsd, a.currency, rates) ?? {
            currency: a.currency,
            error: `No official ${a.currency} exchange rate is stored yet, so give the cost in USD only and say so.`,
          })
        : null;
    return {
      perRequestUsd: usd(costNano(price, usage(1)), 6),
      perMonthUsd,
      ...(converted ? { inOtherCurrency: converted } : {}),
    };
  }

  /**
   * For a reseller's copy: whether the company that made the model has retired its own listing.
   * Seen in the chat evaluation (2026-12-30): DeepInfra's copy of DeepSeek V4 Flash was priced
   * and DeepSeek's retirement of the model was never mentioned (KI-109).
   */
  async function makerRetirement(maker: string, listing: { modelKey: string }) {
    const query = {
      q: listing.modelKey.split('/').pop() ?? listing.modelKey,
      provider: maker,
      directOnly: true,
      sort: 'name',
      dir: 'asc',
      limit: 5,
      offset: 0,
    } as const;
    if ((await lookups.explore(query)).total > 0) return null;
    const retired = (await lookups.explore({ ...query, includeRetired: true })).models;
    if (retired.length === 0) return null;
    return {
      maker,
      models: retired.slice(0, 3).map((m) => ({
        model: m.modelKey,
        name: m.displayName,
        facts: factsOf(m.fields, ['retirement_date', 'status']),
      })),
      note: `This is a reseller's copy, and ${maker}, the company that made the model, has retired it: say so plainly with the date before any price, and suggest ${maker}'s current model.`,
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
    const sizes = sizesFor(a);
    const priced = await costFor(fields, a, sizes, await ratesFor(a));
    if ('error' in priced) return priced;
    const retired = retiredFacts(fields);
    const maker = fields.maker?.value;
    const makerRetired =
      maker && maker !== found.model.providerId ? await makerRetirement(maker, found.model) : null;
    return {
      ...(retired
        ? {
            retired: {
              facts: retired,
              note: "This model is retired or deprecated: say so plainly with its date before its price, and suggest the same company's current model.",
            },
          }
        : {}),
      ...(makerRetired ? { makerRetired } : {}),
      provider: found.model.providerId,
      model: found.model.modelKey,
      ...priced,
      tokensPerRequest: sizes,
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
