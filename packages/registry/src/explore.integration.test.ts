import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG_SOURCES } from './catalog';
import { exploreModels, modelDetail } from './explore';
import { applyRun } from './store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as unknown;
const now = new Date('2026-12-02T12:00:00.000Z');
const base = { sort: 'name' as const, dir: 'asc' as const, limit: 100, offset: 0 };
const keys = (models: { modelKey: string }[]) => models.map((m) => m.modelKey);

describe.skipIf(!databaseUrl)('model explorer queries (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const explore = (query: Record<string, unknown>) =>
    exploreModels(database.db, { ...base, ...query }, now);

  beforeAll(async () => {
    await resetTestDatabase(url);
    for (const [source, file] of [
      [CATALOG_SOURCES[0], 'models-dev.json'],
      [CATALOG_SOURCES[1], 'litellm.json'],
    ] as const) {
      if (!source) throw new Error('missing source');
      await applyRun(database.db, {
        source,
        ...source.parse(fixture(file)),
        contentSha256: 'f',
        now,
      });
    }
    const source = CATALOG_SOURCES[0];
    if (!source) throw new Error('missing source');
    await applyRun(database.db, {
      source,
      records: [
        {
          providerId: 'fireworks-ai',
          providerName: 'Fireworks AI',
          modelKey: 'accounts/fireworks/models/llama-v3p1-8b',
          modelName: 'Llama 3.1 8B',
          values: { input_price: '0.2', output_price: '0.2', open_weights: 'true' },
        },
        {
          providerId: 'freebies',
          providerName: 'Freebies',
          modelKey: 'promo-model-free',
          modelName: 'Promo (free)',
          values: { input_price: '0', output_price: '0', tool_call: 'true' },
        },
        {
          providerId: 'freebies',
          providerName: 'Freebies',
          modelKey: 'free-input-only',
          modelName: 'Free input, paid output',
          values: { input_price: '0', output_price: '0.5' },
        },
      ],
      skipped: 0,
      ignored: 0,
      contentSha256: 'extra',
      now,
    });
  });

  afterAll(async () => {
    await database.close();
  });

  it('can hide free (USD 0) listings, counting them, and keeps partly free and unpriced ones', async () => {
    const all = await explore({ sort: 'input_price' });
    expect(keys(all.models)[0]).toBe('free-input-only');
    expect(keys(all.models)).toContain('promo-model-free');
    const paid = await explore({ sort: 'input_price', excludeFree: true });
    expect(keys(paid.models)).not.toContain('promo-model-free');
    expect(keys(paid.models)).toContain('free-input-only');
    expect(paid.total).toBe(all.total - 1);
    expect(paid.freeHidden).toBe(1);
    expect(all.freeHidden).toBeUndefined();
    // Models with no price at all are not "free": they stay.
    const unpriced = all.models.filter((m) => !m.fields.input_price).length;
    expect(paid.models.filter((m) => !m.fields.input_price).length).toBe(unpriced);
  });

  it('hides retired models unless asked, by status or a past retirement date', async () => {
    const current = keys((await explore({})).models);
    expect(current).toContain('claude-sonnet-4-6');
    expect(current).not.toContain('gemini-2.5-flash');
    expect(current).not.toContain('claude-sonnet-4-5');
    const all = keys((await explore({ includeRetired: true })).models);
    expect(all).toEqual(expect.arrayContaining(['gemini-2.5-flash', 'claude-sonnet-4-5']));
  });

  it('a price filter keeps usable values and counts the disputed or unknown ones it hid', async () => {
    const result = await explore({ maxInputPrice: 1, includeRetired: true });
    const found = keys(result.models);
    expect(found).toEqual(expect.arrayContaining(['gemini-2.5-flash', 'deepseek-v4-pro']));
    expect(found).not.toContain('gemini-2.5-pro');
    expect(found).not.toContain('claude-sonnet-4-6');
    const hidden = result.hidden.find((h) => h.field === 'input_price');
    expect(hidden?.count).toBeGreaterThanOrEqual(1);
  });

  it('sorts by a stated fact with missing values last', async () => {
    const { models } = await explore({ sort: 'input_price', includeRetired: true });
    const prices = models.map((m) => m.fields.input_price);
    const usable = prices.findIndex((p) => !p || p.value === null);
    const numbers = prices
      .slice(0, usable === -1 ? undefined : usable)
      .map((p) => Number(p?.value));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(
      prices.slice(usable === -1 ? prices.length : usable).every((p) => !p || p.value === null),
    ).toBe(true);
  });

  it('filters by capability and modality, and searches names case-insensitively', async () => {
    expect(keys((await explore({ openWeights: true })).models)).toEqual(
      expect.arrayContaining(['deepseek-v4-pro', 'accounts/fireworks/models/llama-v3p1-8b']),
    );
    expect(keys((await explore({ openWeights: true })).models)).not.toContain('claude-sonnet-4-6');
    expect(keys((await explore({ inputModality: 'image' })).models)).not.toContain(
      'deepseek-v4-pro',
    );
    const search = await explore({ q: 'GEMINI', includeRetired: true });
    expect(search.models.length).toBeGreaterThan(0);
    expect(search.models.every((m) => /gemini/i.test(m.modelKey + m.displayName))).toBe(true);
    expect(search.total).toBe(search.models.length);
  });

  it('pages with a total', async () => {
    const page = await explore({ includeRetired: true, limit: 2, offset: 2 });
    expect(page.models).toHaveLength(2);
    expect(page.total).toBeGreaterThan(4);
  });

  it('details a model, even with slashes in its key, with its history and open disputes', async () => {
    const llama = await modelDetail(
      database.db,
      'fireworks-ai',
      'accounts/fireworks/models/llama-v3p1-8b',
      now,
    );
    expect(llama?.model.displayName).toBe('Llama 3.1 8B');
    const pro = await modelDetail(database.db, 'google', 'gemini-2.5-pro', now);
    expect(pro?.openDisputes).toEqual(expect.arrayContaining(['input_price', 'output_price']));
    expect(
      pro?.history
        .filter((h) => h.field === 'input_price')
        .map((h) => h.value)
        .sort(),
    ).toEqual(['0.75', '1.25']);
    expect(pro?.history[0]).toMatchObject({
      sourceName: expect.any(String),
      firstSeenAt: expect.any(String),
    });
    expect(await modelDetail(database.db, 'google', 'nope', now)).toBeNull();
  });
});
