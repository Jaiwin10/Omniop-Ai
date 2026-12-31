import type { ModelDetail, ModelList, ResolvedField } from '@omniop/contracts';
import type { Rates } from '@omniop/registry';
import { describe, expect, it, vi } from 'vitest';
import { CATALOG_TOOLS, createCatalogTools, TOOL_RESULT_MAX_BYTES } from './tools';

const field = (
  value: string | null,
  status: ResolvedField['status'] = 'agreed',
  sources: { sourceId: string; lastConfirmedAt: string }[] = [
    { sourceId: 'models-dev', lastConfirmedAt: '2026-12-10T04:00:00.000Z' },
    { sourceId: 'litellm', lastConfirmedAt: '2026-12-11T04:00:00.000Z' },
  ],
): ResolvedField => ({
  value,
  status,
  stale: false,
  sources: sources.map((s) => ({
    sourceId: s.sourceId,
    value: value ?? '',
    firstSeenAt: '2026-12-01T00:00:00.000Z',
    lastConfirmedAt: s.lastConfirmedAt,
  })),
});

const flash = {
  providerId: 'google',
  providerName: 'Google',
  modelKey: 'gemini-2.5-flash',
  displayName: 'Gemini 2.5 Flash',
  fields: {
    input_price: field('0.3'),
    output_price: field('2.5'),
    context_window: field('1048576', 'single-source', [
      { sourceId: 'models-dev', lastConfirmedAt: '2026-12-10T04:00:00.000Z' },
    ]),
    tool_call: field('true'),
  },
};

function tools(
  overrides: {
    list?: ModelList;
    detail?: ModelDetail | null;
    rates?: Rates | null;
    /** The search limited to makers' own listings. */
    direct?: ModelList;
    /** The same search with retired models included. */
    withRetired?: ModelList;
  } = {},
) {
  const explore = vi.fn(async (query: { directOnly?: boolean; includeRetired?: boolean }) =>
    query.includeRetired && overrides.withRetired
      ? overrides.withRetired
      : query.directOnly && overrides.direct
        ? overrides.direct
        : (overrides.list ?? { models: [flash], total: 1, hidden: [] }),
  );
  const detail = vi.fn(async () =>
    overrides.detail === undefined
      ? { model: flash, history: [], openDisputes: [] }
      : overrides.detail,
  );
  const rates = async () => (overrides.rates === undefined ? null : overrides.rates);
  return { run: createCatalogTools({ explore, detail, rates }), explore, detail };
}

const parse = (content: string) => JSON.parse(content) as Record<string, unknown>;

describe('catalogue tools for chat', () => {
  it('offers three tools, each with a description and an object schema', () => {
    expect(CATALOG_TOOLS.map((t) => t.name)).toEqual([
      'search_models',
      'get_model',
      'estimate_cost',
    ]);
    for (const tool of CATALOG_TOOLS) {
      expect(tool.description.length).toBeGreaterThan(40);
      expect(tool.parameters).toMatchObject({ type: 'object' });
    }
  });

  describe('search_models', () => {
    it('turns the model’s arguments into an explorer query, at most 10 results', async () => {
      const many = Array.from({ length: 12 }, (_, i) => ({ ...flash, modelKey: `m${i}` }));
      const { run, explore } = tools({ list: { models: many, total: 12, hidden: [] } });
      const result = await run({
        id: 'c1',
        name: 'search_models',
        args: {
          query: 'gemini',
          maxInputPrice: 1,
          toolCall: true,
          sort: 'input_price',
          limit: 50,
        },
      });
      expect(explore).toHaveBeenCalledWith(
        expect.objectContaining({
          q: 'gemini',
          maxInputPrice: 1,
          toolCall: true,
          excludeFree: true,
          sort: 'input_price',
          dir: 'asc',
          // A price sort reads more, to leave out half-free listings, then shows at most 10.
          limit: 25,
          offset: 0,
        }),
      );
      expect(parse(result).shown).toBe(10);
    });

    it('returns each fact with its status, sources and the date each source last confirmed it', async () => {
      const { run } = tools({
        list: { models: [flash], total: 42, hidden: [{ field: 'input_price', count: 3 }] },
      });
      const result = parse(await run({ id: 'c1', name: 'search_models', args: {} }));
      expect(result).toMatchObject({
        prices: 'USD per 1 million tokens',
        matching: 42,
        shown: 1,
        notShown: [{ field: 'input_price', count: 3, reason: expect.stringContaining('disputed') }],
      });
      expect((result.models as unknown[])[0]).toEqual({
        provider: 'google',
        model: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash',
        facts: {
          input_price: {
            value: '0.3',
            status: 'agreed',
            sources: [
              { source: 'models.dev', checked: '2026-12-10' },
              { source: 'LiteLLM model prices', checked: '2026-12-11' },
            ],
          },
          output_price: expect.objectContaining({ value: '2.5' }),
          context_window: {
            value: '1048576',
            status: 'single-source',
            sources: [{ source: 'models.dev', checked: '2026-12-10' }],
          },
          tool_call: expect.objectContaining({ value: 'true' }),
        },
      });
    });

    it('leaves free (USD 0) listings out unless asked, and says how many it left out', async () => {
      const { run, explore } = tools({
        list: { models: [flash], total: 1, hidden: [], freeHidden: 4 },
      });
      const result = parse(await run({ id: 'c1', name: 'search_models', args: {} }));
      expect(explore).toHaveBeenLastCalledWith(expect.objectContaining({ excludeFree: true }));
      expect(result.freeListingsLeftOut).toMatchObject({ count: 4 });
      expect(String((result.freeListingsLeftOut as { note: string }).note)).toMatch(/includeFree/);
      await run({ id: 'c2', name: 'search_models', args: { includeFree: true } });
      expect(explore).toHaveBeenLastCalledWith(expect.not.objectContaining({ excludeFree: true }));
    });

    it("shows the maker's own listings first, and resellers only when asked or when the maker has none (KI-109)", async () => {
      // Seen live: "DeepSeek V4 Flash" came back as resellers' copies, one at a 50 times lower price.
      const reseller = { ...flash, providerId: 'joingonka', providerName: 'Joingonka' };
      const { run, explore } = tools({
        direct: { models: [flash], total: 1, hidden: [] },
        list: { models: [reseller, flash], total: 2, hidden: [] },
      });
      const direct = parse(
        await run({ id: 'c1', name: 'search_models', args: { query: 'flash' } }),
      );
      // Only makers' listings were read (the second read looks for retired matches).
      expect(explore.mock.calls.every(([q]) => q.directOnly === true)).toBe(true);
      expect(direct.models).toEqual([expect.objectContaining({ provider: 'google' })]);
      expect(String(direct.sellers)).toMatch(/company that made the model/);

      const asked = parse(
        await run({
          id: 'c2',
          name: 'search_models',
          args: { query: 'flash', includeResellers: true },
        }),
      );
      expect(explore).toHaveBeenLastCalledWith(expect.not.objectContaining({ directOnly: true }));
      expect(asked.models).toHaveLength(2);

      const none = tools({
        direct: { models: [], total: 0, hidden: [] },
        list: { models: [reseller], total: 1, hidden: [] },
      });
      const fallback = parse(await none.run({ id: 'c3', name: 'search_models', args: {} }));
      expect(fallback.models).toEqual([expect.objectContaining({ provider: 'joingonka' })]);
      expect(String(fallback.sellers)).toMatch(/these are resellers/);
    });

    it("says the maker retired a model rather than quoting resellers' copies of it (KI-109)", async () => {
      // Seen live: DeepSeek retired V4 Flash, and the chat priced resellers' copies instead.
      const retiredV4 = {
        ...flash,
        providerId: 'deepseek',
        modelKey: 'deepseek-v4-flash',
        displayName: 'DeepSeek V4 Flash',
        fields: { ...flash.fields, retirement_date: field('2026-09-10', 'single-source') },
      };
      const { run, explore } = tools({
        direct: { models: [], total: 0, hidden: [] },
        withRetired: { models: [retiredV4], total: 1, hidden: [] },
      });
      const result = parse(
        await run({ id: 'c1', name: 'search_models', args: { query: 'DeepSeek V4 Flash' } }),
      );
      expect(explore.mock.calls.every(([q]) => q.directOnly === true)).toBe(true);
      expect(result.models).toEqual([]);
      expect(String(result.sellers)).toMatch(/has retired it/);
      expect(result.retiredOrDeprecatedLeftOut).toMatchObject({
        models: [{ provider: 'deepseek', facts: { retirement_date: { value: '2026-09-10' } } }],
      });
    });

    it("gives every model's exact monthly cost when the usage is passed to the search (KI-109)", async () => {
      // Seen live: after searching, Gemini wrote "₹7.31 a month" itself instead of asking for
      // the cost; the true figure was about ₹148.
      const { run } = tools({
        list: { models: [flash], total: 1, hidden: [] },
        rates: {
          date: '2026-12-11',
          perEur: { EUR: '1', USD: '1.05', INR: '94.5' },
          source: 'European Central Bank euro reference rates',
        },
      });
      const usage = {
        requestsPerMonth: 10_000,
        inputTokensPerRequest: 600,
        outputTokensPerRequest: 250,
        currency: 'INR',
      };
      const result = parse(
        await run({ id: 'c1', name: 'search_models', args: { query: 'flash', usage } }),
      );
      // 10,000 × (600 × 0.30 + 250 × 2.50) / 1M = USD 8.05, at 90 INR to the dollar.
      expect(result.models).toEqual([
        expect.objectContaining({
          model: 'gemini-2.5-flash',
          costForThisUsage: expect.objectContaining({
            perMonthUsd: '8.05',
            inOtherCurrency: expect.objectContaining({ currency: 'INR', perMonth: '724.50' }),
          }),
        }),
      ]);
      expect(String(result.costNote)).toMatch(/exact/);
      const without = parse(
        await run({ id: 'c2', name: 'search_models', args: { query: 'flash' } }),
      );
      expect((without.models as Record<string, unknown>[])[0]).not.toHaveProperty(
        'costForThisUsage',
      );
    });

    it('leaves out speech, live and image models unless they are asked for (KI-109)', async () => {
      const tts = { ...flash, modelKey: 'gemini-2.5-flash-tts' };
      const live = { ...flash, modelKey: 'gemini-3.1-flash-live-preview' };
      const { run } = tools({ list: { models: [tts, live, flash], total: 3, hidden: [] } });
      const plain = parse(await run({ id: 'c1', name: 'search_models', args: { query: 'flash' } }));
      expect(plain.models).toEqual([expect.objectContaining({ model: 'gemini-2.5-flash' })]);
      const asked = parse(
        await run({ id: 'c2', name: 'search_models', args: { query: 'flash tts' } }),
      );
      expect(asked.models).toHaveLength(3);
    });

    it('leaves out fine-tuned listings, which nobody else can buy (KI-109)', async () => {
      const tuned = { ...flash, providerId: 'openai', modelKey: 'ft:gpt-4.1-mini-2025-04-14' };
      const { run } = tools({ list: { models: [tuned, flash], total: 2, hidden: [] } });
      const result = parse(await run({ id: 'c1', name: 'search_models', args: {} }));
      expect(result.models).toEqual([expect.objectContaining({ model: 'gemini-2.5-flash' })]);
    });

    it('leaves out listings with one price of USD 0 when sorting by price (KI-109)', async () => {
      // Seen live: "cheap" listed old Perplexity models at USD 0 input and an embedding model.
      const halfFree = {
        ...flash,
        modelKey: 'pplx-7b-online',
        fields: { ...flash.fields, input_price: field('0') },
      };
      const { run, explore } = tools({ list: { models: [halfFree, flash], total: 2, hidden: [] } });
      const cheap = parse(
        await run({ id: 'c1', name: 'search_models', args: { sort: 'input_price', limit: 1 } }),
      );
      expect(explore).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 25 }));
      expect(cheap.models).toEqual([expect.objectContaining({ model: 'gemini-2.5-flash' })]);
      const asked = parse(
        await run({
          id: 'c2',
          name: 'search_models',
          args: { sort: 'input_price', includeFree: true },
        }),
      );
      expect(asked.models).toHaveLength(2);
    });

    it('puts the closest names first and says which matching models are retired (KI-109)', async () => {
      // Seen live: "Gemini 2.5 Flash" showed only its voice and audio variants, because the plain
      // model retired on 1 Dec 2026 and the search did not say so; the chat then invented a reason.
      const variant = (key: string, name: string) => ({
        ...flash,
        modelKey: key,
        displayName: name,
      });
      const tts = variant('gemini-2.5-flash-tts', 'Gemini 2.5 Flash TTS');
      const lite = variant('gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite');
      const exact = variant('gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite');
      const retiredFlash = {
        ...flash,
        fields: { ...flash.fields, retirement_date: field('2026-12-01', 'single-source') },
      };
      const { run, explore } = tools({
        list: { models: [tts, lite], total: 2, hidden: [] },
        withRetired: { models: [retiredFlash, tts, lite], total: 3, hidden: [] },
      });
      const result = parse(
        await run({
          id: 'c1',
          name: 'search_models',
          args: { query: 'Gemini 2.5 Flash-Lite', limit: 1 },
        }),
      );
      expect(explore).toHaveBeenCalledWith(expect.objectContaining({ limit: 25 }));
      expect(result.models).toEqual([expect.objectContaining({ name: exact.displayName })]);
      expect(result.retiredOrDeprecatedLeftOut).toMatchObject({
        models: [
          {
            model: 'gemini-2.5-flash',
            facts: { retirement_date: { value: '2026-12-01' } },
          },
        ],
        note: expect.stringMatching(/say so plainly/),
      });
    });

    it('answers bad arguments with an error the model can read, without querying', async () => {
      const { run, explore } = tools();
      const result = parse(
        await run({ id: 'c1', name: 'search_models', args: { maxInputPrice: -1 } }),
      );
      expect(result.error).toMatch(/arguments/i);
      expect(explore).not.toHaveBeenCalled();
    });
  });

  describe('get_model', () => {
    it('returns every fact and the open disputes', async () => {
      const { run, detail } = tools({
        detail: { model: flash, history: [], openDisputes: ['context_window'] },
      });
      const result = parse(
        await run({
          id: 'c1',
          name: 'get_model',
          args: { provider: 'google', model: 'gemini-2.5-flash' },
        }),
      );
      expect(detail).toHaveBeenCalledWith('google', 'gemini-2.5-flash');
      expect(result).toMatchObject({
        model: 'gemini-2.5-flash',
        openDisputes: ['context_window'],
        facts: { input_price: { value: '0.3' } },
      });
    });

    it('says plainly when the catalogue has no such model', async () => {
      const { run } = tools({ detail: null });
      const result = parse(
        await run({ id: 'c1', name: 'get_model', args: { provider: 'x', model: 'y' } }),
      );
      expect(result.error).toMatch(/not in the catalogue/);
    });
  });

  describe('estimate_cost', () => {
    const args = {
      provider: 'google',
      model: 'gemini-2.5-flash',
      requestsPerMonth: 10_000,
      inputTokensPerRequest: 1_000,
      outputTokensPerRequest: 500,
    };

    it('works the cost out exactly from the catalogue prices it used', async () => {
      const { run } = tools();
      const result = parse(await run({ id: 'c1', name: 'estimate_cost', args }));
      // 10M input tokens at 0.30 + 5M output tokens at 2.50 = 3.00 + 12.50
      expect(result).toMatchObject({
        perRequestUsd: '0.001550',
        perMonthUsd: '15.50',
        pricesUsed: {
          input_price: { value: '0.3', status: 'agreed' },
          output_price: { value: '2.5', status: 'agreed' },
        },
      });
      expect(result.note).toMatch(/model calls only/i);
    });

    it('gives the cost in another currency only at a stored official rate, with its date (KI-109)', async () => {
      // Seen live: the chat converted to rupees at a rate it made up ("around 87 INR per USD").
      const rates: Rates = {
        date: '2026-12-12',
        perEur: { EUR: '1', USD: '1.05', INR: '94.5' },
        source: 'European Central Bank euro reference rates',
      };
      const { run } = tools({ rates });
      const result = parse(
        await run({ id: 'c1', name: 'estimate_cost', args: { ...args, currency: 'INR' } }),
      );
      // 15.50 USD at 94.5 / 1.05 = 90 INR per USD
      expect(result).toMatchObject({
        perMonthUsd: '15.50',
        inOtherCurrency: {
          currency: 'INR',
          perMonth: '1395.00',
          rate: '1 USD = 90.0000 INR',
          rateDate: '2026-12-12',
          source: 'European Central Bank euro reference rates',
        },
      });
      const unknown = parse(
        await tools({ rates: null }).run({
          id: 'c2',
          name: 'estimate_cost',
          args: { ...args, currency: 'INR' },
        }),
      );
      expect(unknown.perMonthUsd).toBe('15.50');
      expect(unknown.inOtherCurrency).toMatchObject({
        currency: 'INR',
        error: expect.stringMatching(/USD only/),
      });
      expect(unknown.inOtherCurrency).not.toHaveProperty('perMonth');
      const plain = parse(await run({ id: 'c3', name: 'estimate_cost', args }));
      expect(plain).not.toHaveProperty('inOtherCurrency');
    });

    it('refuses to estimate from a disputed or unknown price', async () => {
      const disputed = {
        ...flash,
        fields: { ...flash.fields, output_price: field('2.5', 'disputed') },
      };
      const { run } = tools({
        detail: { model: disputed, history: [], openDisputes: ['output_price'] },
      });
      const result = parse(await run({ id: 'c1', name: 'estimate_cost', args }));
      expect(result.error).toMatch(/output price is disputed/);
      expect(result).not.toHaveProperty('perMonthUsd');

      const unknown = {
        ...flash,
        fields: { ...flash.fields, input_price: field(null, 'unknown') },
      };
      const { run: run2 } = tools({ detail: { model: unknown, history: [], openDisputes: [] } });
      expect(parse(await run2({ id: 'c1', name: 'estimate_cost', args })).error).toMatch(
        /input price is unknown/,
      );
    });

    it("uses Omniop's typical token sizes when the person gave none, and says so", async () => {
      // Seen in the chat evaluation (2026-12-30): with no sizes given, the model made them up
      // (1,000 and 500 tokens in one reply, 500 and 250 in another), so the same question got
      // costs twice apart, and neither matched the plan page's sizes (TYPICAL_TOKENS).
      const { run } = tools();
      const { inputTokensPerRequest: _in, outputTokensPerRequest: _out, ...noSizes } = args;
      const chat = parse(await run({ id: 'c1', name: 'estimate_cost', args: noSizes }));
      // 10,000 × (1,500 × 0.30 + 400 × 2.50) / 1M = USD 14.50
      expect(chat).toMatchObject({
        perMonthUsd: '14.50',
        tokensPerRequest: { input: 1500, output: 400, assumed: expect.stringMatching(/typical/) },
      });
      const summaries = parse(
        await run({
          id: 'c2',
          name: 'estimate_cost',
          args: { ...noSizes, task: 'summarization' },
        }),
      );
      // 10,000 × (2,000 × 0.30 + 300 × 2.50) / 1M = USD 13.50
      expect(summaries).toMatchObject({
        perMonthUsd: '13.50',
        tokensPerRequest: { input: 2000, output: 300 },
      });
    });

    it('uses the sizes the person gave as they are', async () => {
      const { run } = tools();
      const result = parse(await run({ id: 'c1', name: 'estimate_cost', args }));
      expect(result.tokensPerRequest).toEqual({ input: 1000, output: 500 });
    });

    it('says when a priced listing is retired, from its own catalogue facts', async () => {
      const retired = {
        ...flash,
        fields: {
          ...flash.fields,
          status: field('deprecated', 'single-source'),
          retirement_date: field('2026-09-10', 'single-source'),
        },
      };
      const { run } = tools({ detail: { model: retired, history: [], openDisputes: [] } });
      const result = parse(await run({ id: 'c1', name: 'estimate_cost', args }));
      expect(result.perMonthUsd).toBe('15.50');
      expect(result.retired).toMatchObject({
        facts: { retirement_date: { value: '2026-09-10' }, status: { value: 'deprecated' } },
        note: expect.stringMatching(/say so/i),
      });
    });

    it("says when a reseller's copy is of a model its maker has retired (2026-12-30)", async () => {
      // Seen in the chat evaluation: asked about DeepSeek V4 Flash, the chat priced DeepInfra's
      // copy and never said that DeepSeek had retired the model (KI-109).
      const copy = {
        providerId: 'deepinfra',
        providerName: 'DeepInfra',
        modelKey: 'deepseek-ai/DeepSeek-V4-Flash',
        displayName: 'DeepSeek V4 Flash',
        fields: { ...flash.fields, maker: field('deepseek', 'single-source') },
      };
      const makers = {
        ...flash,
        providerId: 'deepseek',
        modelKey: 'deepseek-v4-flash',
        displayName: 'DeepSeek V4 Flash',
        fields: { retirement_date: field('2026-09-10', 'single-source') },
      };
      const { run, explore } = tools({
        detail: { model: copy, history: [], openDisputes: [] },
        direct: { models: [], total: 0, hidden: [] },
        withRetired: { models: [makers], total: 1, hidden: [] },
      });
      const result = parse(
        await run({
          id: 'c1',
          name: 'estimate_cost',
          args: { ...args, provider: 'deepinfra', model: 'deepseek-ai/DeepSeek-V4-Flash' },
        }),
      );
      expect(result.makerRetired).toMatchObject({
        maker: 'deepseek',
        models: [
          { model: 'deepseek-v4-flash', facts: { retirement_date: { value: '2026-09-10' } } },
        ],
        note: expect.stringMatching(/retired/i),
      });
      expect(explore).toHaveBeenCalledWith(
        expect.objectContaining({ provider: 'deepseek', directOnly: true }),
      );
    });

    it("adds nothing when the maker still sells the model, or for the maker's own listing", async () => {
      const copy = {
        ...flash,
        providerId: 'deepinfra',
        fields: { ...flash.fields, maker: field('google', 'single-source') },
      };
      const current = tools({
        detail: { model: copy, history: [], openDisputes: [] },
        direct: { models: [flash], total: 1, hidden: [] },
        withRetired: { models: [flash], total: 1, hidden: [] },
      });
      const result = parse(await current.run({ id: 'c1', name: 'estimate_cost', args }));
      expect(result).not.toHaveProperty('makerRetired');
      expect(result).not.toHaveProperty('retired');
      const own = tools();
      expect(parse(await own.run({ id: 'c2', name: 'estimate_cost', args }))).not.toHaveProperty(
        'makerRetired',
      );
      expect(own.explore).not.toHaveBeenCalled();
    });

    it('rejects impossible volumes', async () => {
      const { run } = tools();
      const result = parse(
        await run({ id: 'c1', name: 'estimate_cost', args: { ...args, requestsPerMonth: 2.5 } }),
      );
      expect(result.error).toMatch(/arguments/i);
    });
  });

  it('answers an unknown tool with an error, and a failing lookup without its details', async () => {
    const { run } = tools();
    expect(parse(await run({ id: 'c1', name: 'delete_everything', args: {} })).error).toMatch(
      /no tool/i,
    );
    const failing = createCatalogTools({
      explore: async () => {
        throw new Error('connection refused at 10.0.0.5');
      },
      detail: async () => null,
    });
    const result = await failing({ id: 'c1', name: 'search_models', args: {} });
    expect(parse(result).error).toMatch(/could not be read/);
    expect(result).not.toContain('10.0.0.5');
  });

  it('keeps every result small enough to send back', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ ...flash, modelKey: `m-${i}` }));
    const { run } = tools({ list: { models: many, total: 10, hidden: [] } });
    const result = await run({ id: 'c1', name: 'search_models', args: { limit: 10 } });
    expect(Buffer.byteLength(result)).toBeLessThanOrEqual(TOOL_RESULT_MAX_BYTES);
  });
});
