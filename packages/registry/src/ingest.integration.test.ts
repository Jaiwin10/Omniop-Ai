import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SourceFetchError } from './fetch';
import { ingestAll } from './ingest';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('ingestAll (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('runs every source and records a failure without stopping the others', async () => {
    const outcomes = await ingestAll(database.db, {
      now: new Date('2026-12-02T03:17:00Z'),
      load: async (source) => {
        if (source.id === 'litellm') throw new SourceFetchError('timeout');
        const text = readFileSync(new URL('../fixtures/models-dev.json', import.meta.url), 'utf8');
        return { json: JSON.parse(text), sha256: 'fixture' };
      },
    });
    expect(outcomes.map((o) => [o.sourceId, o.status])).toEqual([
      ['models-dev', 'succeeded'],
      ['litellm', 'failed'],
    ]);
    const { rows } = await database.pool.query(
      'select source_id, status, error from registry_runs order by started_at, source_id',
    );
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source_id: 'models-dev', status: 'succeeded' }),
        expect.objectContaining({ source_id: 'litellm', status: 'failed', error: 'timeout' }),
      ]),
    );
  });
});
