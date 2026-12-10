import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createFakeProvider, type GenerateRequest } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject, setStatus } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  );
const brief = {
  summary: 'Summaries.',
  capabilities: [{ id: 'summarization' as const, origin: 'stated' as const, quote: 'summaries' }],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};
/** Tiny limits so each quota is reached quickly; the real ones live in the plan. */
const plans = {
  beta: {
    name: 'Private beta',
    limits: { projects: 1, designsPerDay: 1, proofRunsPerDay: 1, handoffsPerDay: 1 },
  },
};

describe.skipIf(!databaseUrl)('plans and quotas (requires a *_test DATABASE_URL)', () => {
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

  it('refuses plainly once a beta limit is reached, and admins see each plan', async () => {
    const h = await createHarness(database, { plans });
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('busy');
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const cookie = await h.signInAs(email);
    const viewer = (await h.get('/test/viewer', cookie)).json();

    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'P',
      description: 'P',
      brief,
    });
    const second = await h.send(
      'POST',
      '/v1/projects',
      { description: 'Another product that summarises text.' },
      cookie,
    );
    expect([second.statusCode, second.json().error.code]).toEqual([409, 'quota_reached']);
    expect(second.json().error.message).toMatch(/1 project/);

    await setStatus(database.db, viewer.workspaceId, project.id, 'confirmed');
    const designed = await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie);
    expect(designed.statusCode).toBe(201);
    const again = await h.send('POST', `/v1/projects/${project.id}/blueprint`, {}, cookie);
    expect([again.statusCode, again.json().error.code]).toEqual([409, 'quota_reached']);
    expect(again.json().error.message).toMatch(/midnight UTC/);

    const option = designed.json().options[0];
    expect(
      (
        await h.send(
          'POST',
          `/v1/projects/${project.id}/handoffs`,
          { architectureId: option.id },
          cookie,
        )
      ).statusCode,
    ).toBe(201);
    const handoff = await h.send(
      'POST',
      `/v1/projects/${project.id}/handoffs`,
      { architectureId: option.id },
      cookie,
    );
    expect([handoff.statusCode, handoff.json().error.code]).toEqual([409, 'quota_reached']);

    await database.pool.query(
      `insert into proof_runs (workspace_id, project_id, status, instructions, max_output_tokens, cases, models, spend_limit_usd, worst_case_usd, finished_at)
       values ($1, $2, 'done', '', 64, '[]', '[]', 1, 0, now())`,
      [viewer.workspaceId, project.id],
    );
    const run = await h.send(
      'POST',
      `/v1/projects/${project.id}/prooflab/runs`,
      { models: [{ providerId: 'anthropic', modelKey: 'x' }], spendLimitUsd: '1' },
      cookie,
    );
    expect([run.statusCode, run.json().error.code]).toEqual([409, 'quota_reached']);

    const people = (await h.get('/v1/admin/people', admin)).json().people;
    expect(people.find((p: { email: string }) => p.email === email)?.plan).toBe('Private beta');
    await h.app.close();
  });

  it('analyses projects with the extraction model when one is set', async () => {
    const seen: string[] = [];
    const provider = createFakeProvider({
      delayMs: 0,
      script: (request: GenerateRequest) => {
        seen.push(request.model);
        return { deltas: ['not json'] };
      },
    });
    const h = await createHarness(database, {
      provider,
      env: { aiExtractionModel: { provider: 'google', model: 'gemini-2.5-pro' } },
    });
    const cookie = await h.signInAs(ADMIN);
    await h.send(
      'POST',
      '/v1/projects',
      { description: 'A tool that summarises support tickets.' },
      cookie,
    );
    expect(seen[0]).toBe('gemini-2.5-pro');
    await h.app.close();
  });
});
