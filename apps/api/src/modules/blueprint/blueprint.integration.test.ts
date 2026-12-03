import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { addBriefVersion, createProject, setStatus } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;
const brief = {
  summary: 'A support assistant that summarises tickets and takes payments.',
  capabilities: [
    { id: 'summarization' as const, origin: 'stated' as const, quote: 'summarises' },
    { id: 'payments' as const, origin: 'stated' as const, quote: 'payments' },
  ],
  monthlyUsers: { value: 1000, origin: 'stated' as const, quote: '1,000 users' },
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

describe.skipIf(!databaseUrl)('blueprint API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
    for (const [source, file] of [
      [CATALOG_SOURCES[0], 'models-dev.json'],
      [CATALOG_SOURCES[1], 'litellm.json'],
    ] as const) {
      if (!source) throw new Error('missing source');
      await applyRun(database.db, {
        source,
        ...source.parse(fixture(file)),
        contentSha256: 'f',
        now: new Date(),
      });
    }
  });
  afterAll(async () => {
    await database.close();
  });

  async function setup() {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Support',
      description:
        'A support assistant for 1,000 users that summarises tickets and takes payments.',
      brief,
    });
    return { h, cookie, viewer, project };
  }

  it('designs options for a confirmed project only, with evidence and a graph', async () => {
    const { h, cookie, viewer, project } = await setup();
    const draft = await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie);
    expect([draft.statusCode, draft.json().error.code]).toEqual([409, 'not_confirmed']);
    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    const response = await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie);
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body).toMatchObject({ generation: 1, briefVersion: 1, briefChanged: false });
    const cheapest = body.options.find((o: { profiles: string[] }) =>
      o.profiles.includes('cheapest'),
    );
    const summary = cheapest.choices.find(
      (c: { capability: string }) => c.capability === 'summarization',
    );
    expect(summary.kind).toBe('model');
    expect(['anthropic', 'deepseek']).toContain(summary.model.providerId);
    expect(
      cheapest.choices.find((c: { capability: string }) => c.capability === 'payments').kind,
    ).toBe('conventional');
    expect(cheapest.graph.edges).toEqual(
      expect.arrayContaining([{ from: 'app', to: 'component:payments', kind: 'depends_on' }]),
    );
    const modelKey = `model:${summary.model.providerId}/${summary.model.modelKey}`;
    const deps = (
      await h.get(
        `/v1/projects/${project.id}/blueprint/${cheapest.id}/dependents?key=${encodeURIComponent(modelKey)}`,
        cookie,
      )
    ).json();
    expect(deps).toMatchObject({
      dependents: ['component:summarization'],
      costliest: { key: 'component:summarization' },
    });
    await h.app.close();
  });

  it('says when the brief changed after the options were designed, and regenerates', async () => {
    const { h, cookie, viewer, project } = await setup();
    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie);
    await addBriefVersion(
      database.db,
      viewer.workspaceId,
      project.id,
      viewer.userId,
      { ...brief, summary: 'Changed' },
      'edited',
    );
    expect((await h.get(`/v1/projects/${project.id}/blueprint`, cookie)).json()).toMatchObject({
      generation: 1,
      briefChanged: true,
    });
    const again = (await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie)).json();
    expect(again).toMatchObject({ generation: 2, briefVersion: 2, briefChanged: false });
    await h.app.close();
  });

  it('is private to the workspace', async () => {
    const { h, cookie, viewer, project } = await setup();
    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie);
    const email = uniqueEmail('other');
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const other = await h.signInAs(email);
    expect((await h.get(`/v1/projects/${project.id}/blueprint`, other)).statusCode).toBe(404);
    expect(
      (await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, other)).statusCode,
    ).toBe(404);
    expect(
      (await h.get('/v1/projects/00000000-0000-4000-8000-000000000000/blueprint', cookie))
        .statusCode,
    ).toBe(404);
    await h.app.close();
  });
});
