import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN_SOURCE, CATALOG_SOURCES } from './catalog';
import { applyRun } from './store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
const [modelsDev, liteLlm] = CATALOG_SOURCES as [
  (typeof CATALOG_SOURCES)[0],
  (typeof CATALOG_SOURCES)[0],
];
const at = (iso: string) => new Date(iso);

describe.skipIf(!databaseUrl)('registry runs (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const query = async <T>(text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows as T[];
  const run = (source: typeof modelsDev, json: unknown, now: string) =>
    applyRun(database.db, { source, ...source.parse(json), contentSha256: 'test', now: at(now) });
  const observations = (model: string, field: string) =>
    query<{ source_id: string; value: string }>(
      `select o.source_id, o.value from registry_observations o
       join registry_offerings f on f.id = o.offering_id
       where f.provider_id = 'google' and f.model_key = $1 and o.field = $2
       order by o.first_seen_at`,
      [model, field],
    );
  const openDisputes = () =>
    query<{ model_key: string; field: string }>(
      `select f.model_key, d.field from registry_disputes d
       join registry_offerings f on f.id = d.offering_id where d.status = 'open'
       order by f.model_key, d.field`,
    );

  beforeEach(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('the same data twice adds nothing the second time and confirms everything', async () => {
    const first = await run(modelsDev, fixture('models-dev.json'), '2026-12-01T03:17:00Z');
    expect(first.inserted).toBeGreaterThan(20);
    const second = await run(modelsDev, fixture('models-dev.json'), '2026-12-02T03:17:00Z');
    expect(second).toMatchObject({ inserted: 0, confirmed: first.inserted });
    const [runs] = await query<{ n: number }>(
      "select count(*)::int as n from registry_runs where status = 'succeeded'",
    );
    expect(runs?.n).toBe(2);
  });

  it('a price change adds an observation and keeps the old one', async () => {
    await run(modelsDev, fixture('models-dev.json'), '2026-12-01T03:17:00Z');
    const changed = fixture('models-dev.json');
    changed.google.models['gemini-2.5-flash'].cost.input = 0.35;
    const summary = await run(modelsDev, changed, '2026-12-02T03:17:00Z');
    expect(summary.inserted).toBe(1);
    expect(await observations('gemini-2.5-flash', 'input_price')).toEqual([
      { source_id: 'models-dev', value: '0.3' },
      { source_id: 'models-dev', value: '0.35' },
    ]);
  });

  it('an offering the source drops keeps its values, which stop being confirmed', async () => {
    await run(modelsDev, fixture('models-dev.json'), '2026-12-01T03:17:00Z');
    const dropped = fixture('models-dev.json');
    delete dropped.google.models['gemini-2.5-pro'];
    await run(modelsDev, dropped, '2026-12-09T03:17:00Z');
    const [row] = await query<{ last_confirmed_at: Date }>(
      `select o.last_confirmed_at from registry_observations o join registry_offerings f
       on f.id = o.offering_id where f.model_key = 'gemini-2.5-pro' and o.field = 'input_price'`,
    );
    expect(row?.last_confirmed_at.toISOString()).toBe('2026-12-01T03:17:00.000Z');
  });

  it('sources that disagree open one dispute per field, closed when they agree again', async () => {
    await run(modelsDev, fixture('models-dev.json'), '2026-12-01T03:17:00Z');
    const opened = await run(liteLlm, fixture('litellm.json'), '2026-12-01T03:20:00Z');
    expect(opened.disputesOpened).toBeGreaterThanOrEqual(2);
    expect(await openDisputes()).toEqual(
      expect.arrayContaining([
        { model_key: 'gemini-2.5-pro', field: 'input_price' },
        { model_key: 'gemini-2.5-pro', field: 'output_price' },
      ]),
    );
    await run(liteLlm, fixture('litellm.json'), '2026-12-02T03:20:00Z');
    expect((await openDisputes()).filter((d) => d.field === 'input_price')).toHaveLength(1);

    const agreeing = fixture('litellm.json');
    agreeing['gemini/gemini-2.5-pro'].input_cost_per_token = 7.5e-7;
    const closed = await run(liteLlm, agreeing, '2026-12-03T03:20:00Z');
    expect(closed.disputesClosed).toBeGreaterThanOrEqual(1);
    expect(await openDisputes()).not.toContainEqual({
      model_key: 'gemini-2.5-pro',
      field: 'input_price',
    });
  });

  it('a value an admin verified stays settled until a source changes', async () => {
    await run(modelsDev, fixture('models-dev.json'), '2026-12-01T03:17:00Z');
    await run(liteLlm, fixture('litellm.json'), '2026-12-01T03:20:00Z');
    await database.pool.query(
      `insert into registry_sources (id, name, url, licence, kind) values ($1, $2, $3, $4, 'manual')`,
      [ADMIN_SOURCE.id, ADMIN_SOURCE.name, ADMIN_SOURCE.url, ADMIN_SOURCE.licence],
    );
    await database.pool.query(
      `insert into registry_observations (offering_id, field, source_id, value, first_seen_at, last_confirmed_at, evidence_url)
       select id, 'input_price', 'admin', '1.25', '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z', 'https://ai.google.dev/pricing'
       from registry_offerings where model_key = 'gemini-2.5-pro'`,
    );
    await database.pool.query(
      `update registry_disputes set status = 'resolved', resolved_at = now()
       where field = 'input_price' and offering_id = (select id from registry_offerings where model_key = 'gemini-2.5-pro')`,
    );
    await run(liteLlm, fixture('litellm.json'), '2026-12-02T03:20:00Z');
    await run(modelsDev, fixture('models-dev.json'), '2026-12-02T03:17:00Z');
    expect(await openDisputes()).not.toContainEqual({
      model_key: 'gemini-2.5-pro',
      field: 'input_price',
    });

    const moved = fixture('models-dev.json');
    moved.google.models['gemini-2.5-pro'].cost.input = 0.8;
    await run(modelsDev, moved, '2026-12-03T03:17:00Z');
    expect(await openDisputes()).toContainEqual({
      model_key: 'gemini-2.5-pro',
      field: 'input_price',
    });
  });
});
