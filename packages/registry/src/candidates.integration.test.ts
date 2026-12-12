import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { candidateModels, evidenceFor } from './candidates';
import { CATALOG_SOURCES } from './catalog';
import { applyRun } from './store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as unknown;
const now = new Date('2026-12-02T12:00:00.000Z');
const keys = (list: { providerId: string; modelKey: string }[]) =>
  list.map((c) => `${c.providerId}/${c.modelKey}`);

describe.skipIf(!databaseUrl)('candidate models (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 2 });
  const [modelsDev, liteLlm] = CATALOG_SOURCES;

  beforeAll(async () => {
    await resetTestDatabase(url);
    if (!modelsDev || !liteLlm) throw new Error('missing sources');
    for (const [source, file] of [
      [modelsDev, 'models-dev.json'],
      [liteLlm, 'litellm.json'],
    ] as const) {
      await applyRun(database.db, {
        source,
        ...source.parse(fixture(file)),
        contentSha256: 'f',
        now,
      });
    }
    const extra = (
      source: typeof modelsDev,
      values: Record<string, string>,
      providerId = 'openai',
      modelKey = 'test-disputed',
    ) =>
      applyRun(database.db, {
        source,
        records: [{ providerId, providerName: providerId, modelKey, modelName: modelKey, values }],
        skipped: 0,
        ignored: 0,
        contentSha256: 'x',
        now,
      });
    await extra(modelsDev, { input_price: '1', output_price: '2' });
    await extra(liteLlm, { input_price: '3', output_price: '2' });
    await extra(
      modelsDev,
      { input_price: '0.01', output_price: '0.02' },
      'nano-gpt',
      'cheap-resold',
    );
    // A USD 0 listing is a free tier or a missing price, not what running it costs (KI-86).
    await extra(modelsDev, { input_price: '0', output_price: '0' }, 'anthropic', 'test-free');
    await extra(modelsDev, { input_price: '0', output_price: '1' }, 'anthropic', 'test-free-input');
  });

  afterAll(async () => {
    await database.close();
  });

  it('offers only direct providers, current models and usable prices', async () => {
    const found = keys(await candidateModels(database.db, {}, now));
    expect(found).toEqual(
      expect.arrayContaining(['anthropic/claude-sonnet-4-6', 'deepseek/deepseek-v4-pro']),
    );
    expect(found).not.toContain('nano-gpt/cheap-resold');
    expect(found).not.toContain('google/gemini-2.5-flash');
    expect(found).not.toContain('openai/test-disputed');
    expect(found).not.toContain('anthropic/test-free');
    expect(found).toContain('anthropic/test-free-input');
  });

  it('respects modality, tool and open-weight needs', async () => {
    const images = keys(await candidateModels(database.db, { inputModalities: ['image'] }, now));
    expect(images).toContain('anthropic/claude-sonnet-4-6');
    expect(images).not.toContain('deepseek/deepseek-v4-pro');
    expect(keys(await candidateModels(database.db, { openWeights: true }, now))).toEqual([
      'deepseek/deepseek-v4-pro',
    ]);
  });

  it('describes each candidate with numbers and staleness', async () => {
    const [sonnet] = (await candidateModels(database.db, {}, now)).filter(
      (c) => c.modelKey === 'claude-sonnet-4-6',
    );
    expect(sonnet).toMatchObject({
      inputPerM: '3',
      outputPerM: '15',
      contextWindow: 1000000,
      stale: false,
    });
    const later = new Date('2026-12-20T00:00:00.000Z');
    const [old] = (await candidateModels(database.db, {}, later)).filter(
      (c) => c.modelKey === 'claude-sonnet-4-6',
    );
    expect(old?.stale).toBe(true);
  });

  it('gives the evidence behind a candidate: each field with sources and dates', async () => {
    const [sonnet] = (await candidateModels(database.db, {}, now)).filter(
      (c) => c.modelKey === 'claude-sonnet-4-6',
    );
    const evidence = await evidenceFor(database.db, [sonnet?.offeringId ?? ''], now);
    const price = evidence.get(sonnet?.offeringId ?? '')?.input_price;
    expect(price).toMatchObject({
      value: '3',
      sources: expect.arrayContaining([expect.objectContaining({ sourceId: 'models-dev' })]),
    });
  });
});
