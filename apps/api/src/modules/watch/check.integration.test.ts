import { readFileSync } from 'node:fs';
import { buildGraph } from '@omniop/blueprint';
import type { Blueprint, Choice } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { checkWatches, keepWatch, startWatch, watchFor } from '@omniop/watch';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness } from '../../testing/harness';
import { saveGeneration } from '../blueprint/store';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const raw = (name: string) =>
  readFileSync(
    new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
    'utf8',
  );
const modelsDev = (changes: Record<string, number> = {}) => {
  const d = JSON.parse(raw('models-dev.json'));
  for (const [key, input] of Object.entries(changes)) d.anthropic.models[key].cost.input = input;
  return d;
};
const brief = {
  summary: 'Support.',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

describe.skipIf(!databaseUrl)('Stack Watch checker (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const [modelsDevSource, liteLlmSource] = CATALOG_SOURCES;
  const ingest = async (data: unknown, at: Date) => {
    if (!modelsDevSource) throw new Error('missing source');
    await applyRun(database.db, {
      source: modelsDevSource,
      ...modelsDevSource.parse(data),
      contentSha256: String(at.getTime()),
      now: at,
    });
  };

  beforeAll(async () => {
    await resetTestDatabase(url);
    if (!liteLlmSource) throw new Error('missing source');
    await applyRun(database.db, {
      source: liteLlmSource,
      ...liteLlmSource.parse(JSON.parse(raw('litellm.json'))),
      contentSha256: 'l',
      now: new Date('2026-12-01'),
    });
    await ingest(modelsDev(), new Date('2026-12-01'));
  });
  afterAll(async () => {
    await database.close();
  });

  async function watchedOption() {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    await h.app.close();
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Support',
      description: 'Support.',
      brief,
    });
    const { rows } = await database.pool.query(
      "select id from registry_offerings where provider_id = 'anthropic' and model_key = 'claude-sonnet-4-6'",
    );
    const choices: Choice[] = [
      {
        componentId: 'summarization',
        capability: 'summarization',
        componentName: 'Summaries',
        verdict: 'ai_needed',
        kind: 'model',
        model: {
          offeringId: rows[0].id,
          providerId: 'anthropic',
          modelKey: 'claude-sonnet-4-6',
          displayName: 'Claude Sonnet 4.6',
          inputPerM: '3',
          outputPerM: '15',
          stale: false,
        },
        why: '',
        callsPerMonth: 10000,
        tokensInPerCall: 2000,
        tokensOutPerCall: 300,
        monthlyUsd: '105.000000000',
      },
    ];
    const blueprint: Blueprint = {
      assumptions: [],
      options: [
        {
          profiles: ['cheapest'],
          title: 'Cheapest working',
          criterion: 'Lowest cost.',
          choices,
          monthlyUsd: '105.000000000',
          rangeUsd: { low: '52.500000000', high: '210.000000000' },
          notes: [],
          graph: buildGraph(choices),
        },
      ],
    };
    await saveGeneration(database.db, viewer.workspaceId, project.id, viewer.userId, 1, blueprint);
    const { rows: arch } = await database.pool.query(
      'select id from architectures where project_id = $1',
      [project.id],
    );
    await startWatch(
      database.db,
      viewer.workspaceId,
      project.id,
      arch[0].id,
      viewer.userId,
      new Date('2026-12-02'),
    );
    return { workspaceId: viewer.workspaceId, projectId: project.id };
  }

  it('raises one alert for a change that touches the watched option, and none for others', async () => {
    const { workspaceId, projectId } = await watchedOption();
    // Sonnet (watched) rises from 3 to 4; Opus (not watched) from 5 to 6.
    await ingest(
      modelsDev({ 'claude-sonnet-4-6': 4, 'claude-opus-4-6': 6 }),
      new Date('2026-12-05'),
    );
    await checkWatches(database.db, new Date('2026-12-05'));
    await checkWatches(database.db, new Date('2026-12-05'));
    const watch = await watchFor(database.db, workspaceId, projectId);
    expect(
      watch?.alerts.map((a) => [
        a.change.kind,
        a.change.displayName,
        a.change.before,
        a.change.after,
      ]),
    ).toEqual([['price_up', 'Claude Sonnet 4.6', '3', '4']]);
    expect(watch?.checkedAt).not.toBeNull();

    // The price goes back: the alert is resolved, not deleted.
    await ingest(modelsDev(), new Date('2026-12-06'));
    await checkWatches(database.db, new Date('2026-12-06'));
    const reverted = await watchFor(database.db, workspaceId, projectId);
    expect(reverted?.alerts).toHaveLength(1);
    expect(reverted?.alerts[0]?.resolvedAt).not.toBeNull();
  });

  it('keeping the new prices makes them the baseline, so the same change is not raised again', async () => {
    const { workspaceId, projectId } = await watchedOption();
    await ingest(modelsDev({ 'claude-sonnet-4-6': 4 }), new Date('2026-12-07'));
    await checkWatches(database.db, new Date('2026-12-07'));
    expect(
      (await watchFor(database.db, workspaceId, projectId))?.alerts.filter((a) => !a.resolvedAt),
    ).toHaveLength(1);
    await keepWatch(database.db, workspaceId, projectId, new Date('2026-12-07'));
    await checkWatches(database.db, new Date('2026-12-08'));
    const kept = await watchFor(database.db, workspaceId, projectId);
    expect(kept?.alerts.every((a) => a.resolvedAt !== null)).toBe(true);
    expect(kept?.baseline[0]?.inputPerM).toBe('4');
    await ingest(modelsDev(), new Date('2026-12-09'));
  });
});
