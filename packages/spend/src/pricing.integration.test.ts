import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { priceFor } from './pricing';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`../../registry/fixtures/${name}`, import.meta.url), 'utf8'),
  ) as unknown;
const now = new Date('2026-12-02T12:00:00.000Z');

describe.skipIf(!databaseUrl)('registry pricing (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 2 });

  beforeAll(async () => {
    await resetTestDatabase(url);
    for (const [source, file] of [
      [CATALOG_SOURCES[0], 'models-dev.json'],
      [CATALOG_SOURCES[1], 'litellm.json'],
    ] as const) {
      if (!source) throw new Error('missing catalog source');
      await applyRun(database.db, {
        source,
        ...source.parse(fixture(file)),
        contentSha256: 'fixture',
        now,
      });
    }
  });

  afterAll(async () => {
    await database.close();
  });

  it('prices a model both sources agree on', async () => {
    expect(await priceFor(database.db, 'google', 'gemini-2.5-flash', now)).toMatchObject({
      inputPerM: '0.3',
      outputPerM: '2.5',
      basis: 'agreed',
    });
  });

  it('prices a disputed model at the highest source value', async () => {
    expect(await priceFor(database.db, 'google', 'gemini-2.5-pro', now)).toMatchObject({
      inputPerM: '1.25',
      outputPerM: '10',
      basis: 'disputed-max',
    });
  });

  it('cannot price an unknown model', async () => {
    expect(await priceFor(database.db, 'google', 'gemini-unknown', now)).toBeNull();
    expect(await priceFor(database.db, 'nobody', 'gemini-2.5-flash', now)).toBeNull();
  });

  it('prices only an exact model key, never a partial name', async () => {
    expect(await priceFor(database.db, 'google', 'flash', now)).toBeNull();
  });
});
