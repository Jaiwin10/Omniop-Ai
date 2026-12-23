import { startingTwin } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const brief = (integrations: string[]) => ({
  summary: 'A support assistant.',
  capabilities: [{ id: 'chat_assistant' as const, origin: 'stated' as const, quote: 'chat' }],
  requestsPerUserPerMonth: { value: 12, origin: 'answered' as const },
  integrations: integrations.map((value) => ({ value, origin: 'stated' as const, quote: value })),
  constraints: [],
  skippedQuestions: [],
});

describe.skipIf(!databaseUrl)('project stress test API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });
  afterAll(async () => {
    await database.close();
  });

  it('starts from assumptions, saves what people choose and keeps it to their workspace', async () => {
    const h = await createHarness(database);
    const cookie = await h.signInAs(ADMIN);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const make = (integrations: string[]) =>
      createProject(database.db, viewer.workspaceId, viewer.userId, {
        title: 'Support',
        description: 'A support assistant.',
        brief: brief(integrations),
      });
    const project = await make([]);
    const path = `/v1/projects/${project.id}/twin`;

    const initial = await h.get(path, cookie);
    expect(initial.json()).toEqual({
      saved: false,
      usesPerPerson: 12,
      inputs: startingTwin({ usesTools: false }),
    });
    // A project that connects to other systems is assumed to work in steps.
    const agent = await make(['Zendesk']);
    expect((await h.get(`/v1/projects/${agent.id}/twin`, cookie)).json().inputs.steps).toEqual({
      usual: 3,
      worst: 10,
    });

    const inputs = {
      ...startingTwin({ usesTools: true }),
      guards: { maxSteps: 4, monthlyCapUsd: 25 },
      limits: { google: { requestsPerMinute: 60 } },
    };
    const saved = await h.send('PUT', path, inputs, cookie);
    expect(saved.statusCode).toBe(200);
    expect((await h.get(path, cookie)).json()).toMatchObject({ saved: true, inputs });
    const backwards = { ...inputs, steps: { usual: 5, worst: 2 } };
    expect((await h.send('PUT', path, backwards, cookie)).statusCode).toBe(400);

    const exported = (await h.get('/v1/me/export', cookie)).json();
    const mine = exported.workspaces[0].projects.find((p: { id: string }) => p.id === project.id);
    expect(mine.stressTest.guards).toEqual({ maxSteps: 4, monthlyCapUsd: 25 });

    const email = uniqueEmail('other');
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const other = await h.signInAs(email);
    expect((await h.get(path, other)).statusCode).toBe(404);
    expect((await h.send('PUT', path, inputs, other)).statusCode).toBe(404);
    expect((await h.get(path)).statusCode).toBe(401);
    await h.app.close();
  });
});
