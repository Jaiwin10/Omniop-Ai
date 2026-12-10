import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject, setStatus } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const raw = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  );
const brief = {
  summary: 'A support assistant that summarises tickets.',
  capabilities: [{ id: 'summarization' as const, origin: 'stated' as const, quote: 'summarises' }],
  monthlyUsers: { value: 1000, origin: 'stated' as const, quote: '1,000 users' },
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

describe.skipIf(!databaseUrl)('Stack Watch API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  /** Both catalogs, with one model's input price multiplied in every source that lists it. */
  const ingest = async (at: Date, bump?: { providerId: string; modelKey: string }) => {
    const modelsDev = raw('models-dev.json');
    const liteLlm = raw('litellm.json');
    if (bump) {
      const entry = modelsDev[bump.providerId]?.models?.[bump.modelKey];
      if (entry?.cost) entry.cost.input *= 2;
      for (const [key, value] of Object.entries(liteLlm) as [string, Record<string, unknown>][]) {
        const named = key === bump.modelKey || key === `${bump.providerId}/${bump.modelKey}`;
        if (named && typeof value.input_cost_per_token === 'number')
          value.input_cost_per_token *= 2;
      }
    }
    for (const [source, data] of [
      [CATALOG_SOURCES[0], modelsDev],
      [CATALOG_SOURCES[1], liteLlm],
    ] as const) {
      if (!source) throw new Error('missing source');
      await applyRun(database.db, {
        source,
        ...source.parse(data),
        contentSha256: String(at.getTime()),
        now: at,
      });
    }
  };

  beforeAll(async () => {
    await resetTestDatabase(url);
    await ingest(new Date('2026-12-01'));
  });
  afterAll(async () => {
    await database.close();
  });

  it('watches an option, shows only relevant changes with their impact, and keeps new prices', async () => {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Support',
      description: 'A support assistant for 1,000 users that summarises tickets.',
      brief,
    });
    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    const designed = (
      await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie)
    ).json();
    const option = designed.options[0];
    const chosen = option.choices.find((c: { kind: string }) => c.kind === 'model').model;
    const path = `/v1/projects/${project.id}/watch`;

    expect((await h.get(path, cookie)).statusCode).toBe(404);
    const watched = await h.send('PUT', path, { architectureId: option.id }, cookie);
    expect(watched.statusCode).toBe(200);
    expect(watched.json()).toMatchObject({
      architectureId: option.id,
      alerts: [],
      checkedAt: null,
    });

    // Nothing changed: a check raises nothing.
    expect((await h.send('POST', `${path}/check`, {}, cookie)).json().alerts).toEqual([]);

    // The chosen model's input price doubles in every source.
    await ingest(new Date('2026-12-05'), chosen);
    const checked = (await h.send('POST', `${path}/check`, {}, cookie)).json();
    expect(checked.alerts).toHaveLength(1);
    const [alert] = checked.alerts;
    expect(alert).toMatchObject({
      change: { kind: 'price_up', field: 'input', displayName: chosen.displayName },
      components: ['Summaries'],
      stillWorks: true,
      resolvedAt: null,
    });
    expect(alert.todayPick).not.toBeNull();
    expect(Number(checked.impact.afterUsd)).toBeGreaterThan(Number(checked.impact.beforeUsd));

    // Another workspace sees nothing.
    const email = uniqueEmail('watcher');
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const outsider = await h.signInAs(email);
    expect((await h.get(path, outsider)).statusCode).toBe(404);
    expect((await h.send('POST', `${path}/check`, {}, outsider)).statusCode).toBe(404);

    // Keeping the new prices: the alert closes and the cost after equals the new baseline.
    const kept = (await h.send('POST', `${path}/keep`, {}, cookie)).json();
    expect(kept.alerts[0].resolvedAt).not.toBeNull();
    expect(kept.impact.afterUsd).toBe(kept.impact.beforeUsd);

    // Retired: the model no longer works, and today's rule picks something else or nothing.
    await database.pool.query(
      `insert into registry_current (offering_id, field, value, status, last_confirmed_at, sources)
       values ($1, 'status', 'deprecated', 'single-source', now(), 1)
       on conflict (offering_id, field) do update set value = 'deprecated'`,
      [chosen.offeringId],
    );
    const retired = (await h.send('POST', `${path}/check`, {}, cookie)).json();
    const open = retired.alerts.filter((a: { resolvedAt: string | null }) => a.resolvedAt === null);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ change: { kind: 'retired' }, stillWorks: false });
    expect(open[0].todayPick?.modelKey ?? null).not.toBe(chosen.modelKey);

    expect((await h.send('DELETE', path, undefined, cookie)).statusCode).toBe(204);
    expect((await h.get(path, cookie)).statusCode).toBe(404);
    await h.app.close();
  });
});
