import type { Blueprint } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createProject } from '../projects/store';
import { costliest, dependents, latestGeneration, saveGeneration } from './store';

const databaseUrl = process.env.DATABASE_URL;
const model = {
  offeringId: '6f1c2d1e-0000-4000-8000-0000000000b1',
  providerId: 'acme',
  modelKey: 'tiny',
  displayName: 'Tiny',
  inputPerM: '0.1',
  outputPerM: '0.4',
  stale: false,
};
const choice = (id: string, usd: string | null, withModel = true) => ({
  componentId: id,
  capability: id as never,
  componentName: id,
  verdict: 'ai_needed' as const,
  kind: withModel ? ('model' as const) : ('conventional' as const),
  model: withModel ? model : null,
  why: 'x',
  callsPerMonth: 10,
  tokensInPerCall: 1,
  tokensOutPerCall: 1,
  monthlyUsd: usd,
});
const blueprint: Blueprint = {
  assumptions: [{ id: 'monthlyUsers', label: 'People', value: '1000', origin: 'assumed' }],
  options: [
    {
      profiles: ['cheapest'],
      title: 'Cheapest working',
      criterion: 'c',
      choices: [
        choice('summarization', '3.200000000'),
        choice('classification', '0.380000000'),
        choice('payments', null, false),
      ],
      monthlyUsd: '3.580000000',
      rangeUsd: { low: '1.790000000', high: '7.160000000' },
      notes: [],
      graph: {
        nodes: [
          { key: 'app', kind: 'app', label: 'Your application', monthlyUsd: null },
          {
            key: 'component:summarization',
            kind: 'component',
            label: 'Summaries',
            monthlyUsd: '3.200000000',
          },
          {
            key: 'component:classification',
            kind: 'component',
            label: 'Sorting',
            monthlyUsd: '0.380000000',
          },
          { key: 'component:payments', kind: 'component', label: 'Payments', monthlyUsd: null },
          { key: 'model:acme/tiny', kind: 'model', label: 'Tiny', monthlyUsd: '3.580000000' },
          { key: 'provider:acme', kind: 'provider', label: 'acme', monthlyUsd: null },
        ],
        edges: [
          { from: 'app', to: 'component:summarization', kind: 'depends_on' },
          { from: 'app', to: 'component:classification', kind: 'depends_on' },
          { from: 'app', to: 'component:payments', kind: 'depends_on' },
          { from: 'component:summarization', to: 'model:acme/tiny', kind: 'calls' },
          { from: 'component:classification', to: 'model:acme/tiny', kind: 'calls' },
          { from: 'model:acme/tiny', to: 'provider:acme', kind: 'costs_through' },
        ],
      },
    },
  ],
};

describe.skipIf(!databaseUrl)('architecture storage (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 2 });
  const db = database.db;
  let ws = '';
  let other = '';
  let user = '';
  let projectId = '';

  beforeAll(async () => {
    await resetTestDatabase(url);
    const { rows: u } = await database.pool.query(
      `insert into users (name, email, email_verified) values ('a', 'a@example.test', true) returning id`,
    );
    const { rows: w } = await database.pool.query(
      `insert into workspaces (name) values ('A'), ('B') returning id`,
    );
    user = u[0].id;
    ws = w[0].id;
    other = w[1].id;
    projectId = (
      await createProject(db, ws, user, {
        title: 'P',
        description: 'd',
        brief: {
          summary: 's',
          capabilities: [],
          integrations: [],
          constraints: [],
          skippedQuestions: [],
        },
      })
    ).id;
  });

  afterAll(async () => {
    await database.close();
  });

  it('saves generations, keeps old ones, and answers graph questions', async () => {
    expect(await saveGeneration(db, ws, projectId, user, 1, blueprint)).toBe(1);
    expect(await saveGeneration(db, ws, projectId, user, 2, blueprint)).toBe(2);
    const latest = await latestGeneration(db, ws, projectId);
    expect(latest).toMatchObject({
      generation: 2,
      briefVersion: 2,
      assumptions: blueprint.assumptions,
    });
    const option = latest?.options[0];
    expect(option?.graph.edges).toHaveLength(6);
    const id = option?.id ?? '';
    expect((await dependents(db, ws, id, 'model:acme/tiny')).sort()).toEqual([
      'component:classification',
      'component:summarization',
    ]);
    expect(await costliest(db, ws, id)).toEqual({
      key: 'component:summarization',
      label: 'Summaries',
      monthlyUsd: '3.200000000',
    });
    const { rows } = await database.pool.query(
      'select count(distinct generation)::int as n from architectures where project_id = $1',
      [projectId],
    );
    expect(rows[0].n).toBe(2);
  });

  it('is invisible from another workspace', async () => {
    const latest = await latestGeneration(db, ws, projectId);
    const id = latest?.options[0]?.id ?? '';
    expect(await latestGeneration(db, other, projectId)).toBeNull();
    expect(await dependents(db, other, id, 'model:acme/tiny')).toEqual([]);
    expect(await costliest(db, other, id)).toBeNull();
    expect(await saveGeneration(db, other, projectId, user, 1, blueprint)).toBeNull();
  });
});
