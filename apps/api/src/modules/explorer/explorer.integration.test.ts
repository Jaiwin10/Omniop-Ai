import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;

describe.skipIf(!databaseUrl)('model explorer API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
    const now = new Date();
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
          values: { input_price: '0.2' },
        },
      ],
      skipped: 0,
      ignored: 0,
      contentSha256: 'x',
      now,
    });
  });

  afterAll(async () => {
    await database.close();
  });

  it('finds models by the names code uses, without an account', async () => {
    const h = await createHarness(database);
    const list = (await h.get('/v1/models?limit=100')).json().models as {
      providerId: string;
      modelKey: string;
    }[];
    const known = list.find((m) => m.providerId === 'google') ?? list[0];
    if (!known) throw new Error('no fixture model');
    const names = [
      known.modelKey,
      `${known.providerId}/${known.modelKey.toUpperCase()}`,
      `gemini/${known.modelKey}`,
      'nobody/nothing-1',
    ];
    const query = new URLSearchParams(names.map((n): [string, string] => ['name', n]));
    const found = (await h.get(`/v1/models/find?${query}`)).json().models;
    expect(found[known.modelKey]).toMatchObject({ modelKey: known.modelKey });
    expect(found[names[1] ?? '']).toMatchObject({ providerId: known.providerId });
    expect(found[names[2] ?? '']).toMatchObject({ modelKey: known.modelKey });
    expect(found['nobody/nothing-1']).toBeNull();

    expect((await h.get('/v1/models/find')).statusCode).toBe(400);
    const many = Array.from({ length: 51 }, (_, i) => `name=m${i}`).join('&');
    expect((await h.get(`/v1/models/find?${many}`)).statusCode).toBe(400);
    await h.app.close();
  });

  it('lists, filters and reports hidden models, without an account', async () => {
    const h = await createHarness(database);
    const response = await h.get('/v1/models?maxInputPrice=1&includeRetired=true&sort=input_price');
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.models.length).toBeGreaterThan(0);
    expect(body.hidden).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'input_price' })]),
    );
    expect((await h.get('/v1/models?sort=popularity')).statusCode).toBe(400);
    // The registry's own pages stay behind sign-in.
    expect((await h.get('/v1/registry/offerings')).statusCode).toBe(401);
    expect((await h.get('/v1/admin/registry/runs')).statusCode).toBe(401);
    await h.app.close();
  });

  it('details a model whose key contains slashes', async () => {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const response = await h.get(
      '/v1/models/fireworks-ai/accounts/fireworks/models/llama-v3p1-8b',
      cookie,
    );
    expect(response.statusCode).toBe(200);
    expect(response.json().model).toMatchObject({ displayName: 'Llama 3.1 8B' });
    expect((await h.get('/v1/models/google/no-such-model', cookie)).statusCode).toBe(404);
    await h.app.close();
  });

  it('compares two to four models', async () => {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const two = await h.get(
      '/v1/models/compare?m=google/gemini-2.5-pro&m=fireworks-ai/accounts/fireworks/models/llama-v3p1-8b',
      cookie,
    );
    expect(two.statusCode).toBe(200);
    expect(two.json().models.map((m: { model: { modelKey: string } }) => m.model.modelKey)).toEqual(
      ['gemini-2.5-pro', 'accounts/fireworks/models/llama-v3p1-8b'],
    );
    expect((await h.get('/v1/models/compare?m=google/gemini-2.5-pro', cookie)).statusCode).toBe(
      400,
    );
    const five = Array.from({ length: 5 }, () => 'm=google/gemini-2.5-pro').join('&');
    expect((await h.get(`/v1/models/compare?${five}`, cookie)).statusCode).toBe(400);
    expect((await h.get('/v1/models/compare?m=google/x&m=google/y', cookie)).statusCode).toBe(404);
    await h.app.close();
  });
});
