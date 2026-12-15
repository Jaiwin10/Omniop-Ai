import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createFakeProvider } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const MODEL = { provider: 'google', model: 'test-draft-model' };

const brief = {
  summary: 'A support assistant that answers refund questions for a shoe shop.',
  capabilities: [{ id: 'chat_assistant' as const, origin: 'stated' as const }],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

const draft = JSON.stringify({
  instructions: 'Answer refund questions for a shoe shop, briefly.',
  examples: [
    { input: 'Can I return worn shoes?', check: { kind: 'contains', all: ['30 days'] } },
    { input: 'Write a reply to an angry customer.', check: { kind: 'review' } },
  ],
});

describe.skipIf(!databaseUrl)('drafting ProofLab examples (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
    const source = CATALOG_SOURCES[0];
    if (!source) throw new Error('missing catalog source');
    await applyRun(database.db, {
      source,
      records: [
        {
          providerId: MODEL.provider,
          providerName: 'Google',
          modelKey: MODEL.model,
          values: { input_price: '0.10', output_price: '0.40' },
        },
      ],
      skipped: 0,
      ignored: 0,
      contentSha256: 'test',
      now: new Date(),
    });
  });

  afterAll(async () => {
    await database.close();
  });

  async function setUp(provider: ReturnType<typeof createFakeProvider> | null) {
    const h = await createHarness(database, { env: { aiExtractionModel: MODEL }, provider });
    const admin = await h.signInAs(ADMIN);
    const email = uniqueEmail('drafter');
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const cookie = await h.signInAs(email);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Refunds',
      description: 'Refunds.',
      brief,
    });
    return {
      h,
      cookie,
      viewer,
      project,
      draftUrl: `/v1/projects/${project.id}/prooflab/set/draft`,
    };
  }

  it('drafts examples from the brief without saving them, and records the spend', async () => {
    const requests: { system?: string; text: string }[] = [];
    const provider = createFakeProvider({
      delayMs: 0,
      script: (request) => {
        requests.push({ system: request.system, text: request.turns.at(-1)?.text ?? '' });
        return { deltas: [draft] };
      },
    });
    const { h, cookie, viewer, project, draftUrl } = await setUp(provider);
    const response = await h.send('POST', draftUrl, {}, cookie);
    expect(response.statusCode).toBe(200);
    expect(response.json().taskSet).toMatchObject({
      instructions: 'Answer refund questions for a shoe shop, briefly.',
      cases: [
        { id: 'example-1', expected: { kind: 'contains', all: ['30 days'], none: [] } },
        { id: 'example-2', expected: { kind: 'review' } },
      ],
    });
    // Only the brief goes to the model, marked as data.
    expect(requests[0]?.text).toContain('refund questions for a shoe shop');
    expect(requests[0]?.text).toContain('<brief>');
    // A draft is a suggestion: nothing is saved until the person saves it.
    const saved = await h.get(`/v1/projects/${project.id}/prooflab/set`, cookie);
    expect(saved.json()).toEqual({ taskSet: null });
    const ledger = await database.pool.query<{ workflow: string }>(
      'select workflow from ai_spend_ledger where user_id = $1',
      [viewer.userId],
    );
    expect(ledger.rows.map((r) => r.workflow)).toEqual(['drafting']);
    await h.app.close();
  });

  it('says plainly when no usable draft came back, after one repair', async () => {
    let calls = 0;
    const provider = createFakeProvider({
      delayMs: 0,
      script: () => {
        calls += 1;
        return { deltas: ['not json'] };
      },
    });
    const { h, cookie, draftUrl } = await setUp(provider);
    const response = await h.send('POST', draftUrl, {}, cookie);
    expect(response.statusCode).toBe(422);
    expect(response.json().error.code).toBe('not_drafted');
    expect(calls).toBe(2);
    await h.app.close();
  });

  it("never drafts for another workspace's project", async () => {
    const provider = createFakeProvider({ delayMs: 0, script: { deltas: [draft] } });
    const owner = await setUp(provider);
    const other = await setUp(provider);
    const response = await other.h.send('POST', owner.draftUrl, {}, other.cookie);
    expect(response.statusCode).toBe(404);
    await owner.h.app.close();
    await other.h.app.close();
  });

  it('says AI is unavailable when no model is configured', async () => {
    const { h, cookie, draftUrl } = await setUp(null);
    const response = await h.send('POST', draftUrl, {}, cookie);
    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('ai_unavailable');
    await h.app.close();
  });
});
