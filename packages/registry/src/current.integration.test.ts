import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { CATALOG_SOURCES } from './catalog';
import { refreshCurrent } from './current';
import { listOpenDisputes, resolveDispute } from './read';
import { applyRun } from './store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8')) as unknown;
const now = new Date('2026-12-02T03:17:00.000Z');

describe.skipIf(!databaseUrl)('current values (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const rows = async <T>(text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows as T[];
  const current = (model: string, field: string) =>
    rows<{ value: string | null; number: string | null; status: string; sources: number }>(
      `select c.value, c.number::text as number, c.status, c.sources from registry_current c
       join registry_offerings o on o.id = c.offering_id
       where o.provider_id = 'google' and o.model_key = $1 and c.field = $2`,
      [model, field],
    );
  const ingest = async (at = now) => {
    for (const [source, file] of [
      [CATALOG_SOURCES[0], 'models-dev.json'],
      [CATALOG_SOURCES[1], 'litellm.json'],
    ] as const) {
      if (!source) throw new Error('missing source');
      await applyRun(database.db, {
        source,
        ...source.parse(fixture(file)),
        contentSha256: 'fixture',
        now: at,
      });
    }
  };
  const snapshot = () =>
    rows(
      `select offering_id, field, value, number::text, status, sources from registry_current
       order by offering_id, field`,
    );

  beforeEach(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('every run refreshes the resolved value of the offerings it touched', async () => {
    await ingest();
    expect(await current('gemini-2.5-flash', 'input_price')).toEqual([
      { value: '0.3', number: '0.3', status: 'agreed', sources: 2 },
    ]);
    // models.dev and LiteLLM both say so (KI-40).
    expect(await current('gemini-2.5-flash', 'tool_call')).toEqual([
      { value: 'true', number: null, status: 'agreed', sources: 2 },
    ]);
    expect(await current('gemini-2.5-pro', 'input_price')).toEqual([
      { value: null, number: null, status: 'disputed', sources: 2 },
    ]);
  });

  it('resolving a dispute refreshes the field in the same transaction', async () => {
    await ingest();
    const { disputes } = await listOpenDisputes(database.db, { field: 'input_price', limit: 10 });
    const pro = disputes.find((d) => d.modelKey === 'gemini-2.5-pro');
    if (!pro) throw new Error('expected the fixture dispute');
    const [admin] = await rows<{ id: string }>(
      `insert into users (name, email, email_verified) values ('Admin', 'admin@example.test', true) returning id`,
    );
    await resolveDispute(database.db, {
      disputeId: pro.id,
      value: '1.25',
      evidenceUrl: 'https://ai.google.dev/pricing',
      userId: admin?.id ?? '',
      now,
    });
    expect(await current('gemini-2.5-pro', 'input_price')).toEqual([
      { value: '1.25', number: '1.25', status: 'verified', sources: 3 },
    ]);
  });

  it('an identical second run leaves the current values identical', async () => {
    await ingest();
    const before = await snapshot();
    await ingest(new Date('2026-12-03T03:17:00.000Z'));
    expect(await snapshot()).toEqual(before);
  });

  it('a full rebuild reproduces what the runs wrote', async () => {
    await ingest();
    const before = await snapshot();
    await database.pool.query('delete from registry_current');
    expect(await refreshCurrent(database.db, 'all', now)).toBeGreaterThan(0);
    expect(await snapshot()).toEqual(before);
  });
});
