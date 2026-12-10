import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { CATALOG_SOURCES } from './catalog';
import { applyRun } from './store';
import { applyVerifiedValues, type VerifiedValue } from './verified';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
const [modelsDev, liteLlm] = CATALOG_SOURCES as [
  (typeof CATALOG_SOURCES)[0],
  (typeof CATALOG_SOURCES)[0],
];

const checked: VerifiedValue = {
  provider: 'google',
  model: 'gemini-2.5-pro',
  field: 'input_price',
  value: '1.25',
  evidenceUrl: 'https://ai.google.dev/pricing',
  checkedAt: '2026-12-01',
  note: 'Test check.',
  sourcesSeen: [
    { sourceId: 'models-dev', value: '0.75' },
    { sourceId: 'litellm', value: '1.25' },
  ],
};
const unknown: VerifiedValue = { ...checked, model: 'not-a-model' };

describe.skipIf(!databaseUrl)(
  'checked prices settle disputes (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 4 });
    const run = (source: typeof modelsDev, json: unknown, now: string) =>
      applyRun(database.db, {
        source,
        ...source.parse(json),
        contentSha256: 'test',
        now: new Date(now),
      });
    const disputeStatus = async () =>
      (
        await database.pool.query(
          `select d.status, d.resolved_by, d.resolution_note from registry_disputes d
         join registry_offerings f on f.id = d.offering_id
         where f.model_key = 'gemini-2.5-pro' and d.field = 'input_price' order by d.opened_at`,
        )
      ).rows as { status: string; resolved_by: string | null; resolution_note: string }[];
    const current = async () =>
      (
        await database.pool.query(
          `select c.value, c.status from registry_current c join registry_offerings f on f.id = c.offering_id
         where f.model_key = 'gemini-2.5-pro' and c.field = 'input_price'`,
        )
      ).rows[0] as { value: string; status: string };

    beforeEach(async () => {
      await resetTestDatabase(url);
      await run(modelsDev, fixture('models-dev.json'), '2026-12-01T03:17:00Z');
      await run(liteLlm, fixture('litellm.json'), '2026-12-01T03:20:00Z');
    });
    afterAll(async () => {
      await database.close();
    });

    it('settles the dispute it was checked against, with the page as evidence, once', async () => {
      const now = new Date('2026-12-02T00:00:00Z');
      expect(await applyVerifiedValues(database.db, [checked, unknown], now)).toEqual({
        apply: 1,
        no_open_dispute: 0,
        sources_changed: 0,
        too_old: 0,
        unknown_model: 1,
      });
      const [dispute] = await disputeStatus();
      expect(dispute).toMatchObject({ status: 'resolved', resolved_by: null });
      expect(dispute?.resolution_note).toContain('2026-12-01');
      expect(await current()).toMatchObject({ value: '1.25', status: 'verified' });

      const again = await applyVerifiedValues(database.db, [checked], now);
      expect(again.apply).toBe(0);
      expect(again.no_open_dispute).toBe(1);
    });

    it('leaves a dispute for a person when a source moved after the check', async () => {
      const moved = fixture('models-dev.json');
      moved.google.models['gemini-2.5-pro'].cost.input = 0.8;
      await run(modelsDev, moved, '2026-12-02T03:17:00Z');
      const report = await applyVerifiedValues(database.db, [checked], new Date('2026-12-03'));
      expect(report.sources_changed).toBe(1);
      expect((await disputeStatus()).at(-1)?.status).toBe('open');
    });
  },
);
