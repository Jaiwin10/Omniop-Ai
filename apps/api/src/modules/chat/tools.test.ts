import type { ModelDetail, ModelList, ResolvedField } from '@omniop/contracts';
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

function tools(overrides: { list?: ModelList; detail?: ModelDetail | null } = {}) {
  const explore = vi.fn(async () => overrides.list ?? { models: [flash], total: 1, hidden: [] });
  const detail = vi.fn(async () =>
    overrides.detail === undefined
      ? { model: flash, history: [], openDisputes: [] }
      : overrides.detail,
  );
  return { run: createCatalogTools({ explore, detail }), explore, detail };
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
      const { run, explore } = tools();
      await run({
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
          limit: 10,
          offset: 0,
        }),
      );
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
      await run({ id: 'c2', name: 'search_models', args: { includeFree: true, directOnly: true } });
      expect(explore).toHaveBeenLastCalledWith(expect.objectContaining({ directOnly: true }));
      expect(explore).toHaveBeenLastCalledWith(expect.not.objectContaining({ excludeFree: true }));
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
