import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createLogger } from '@omniop/observability';
import { createFakeProvider, type FakeScript } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';

const databaseUrl = process.env.DATABASE_URL;
const MODEL = { provider: 'google', model: 'test-chat-model' };
const DESCRIPTION =
  'A support assistant for 20,000 users that summarises tickets and classifies them. Budget ₹30,000 per month.';
const BRIEF = {
  summary: 'A support assistant that summarises and classifies tickets.',
  capabilities: [
    { id: 'chat_assistant', origin: 'stated', quote: 'support assistant' },
    { id: 'summarization', origin: 'stated', quote: 'summarises tickets' },
    { id: 'classification', origin: 'stated', quote: 'classifies them' },
  ],
  monthlyUsers: { value: 20000, origin: 'stated', quote: '20,000 users' },
  budget: {
    value: { amount: 30000, currency: 'INR' },
    origin: 'stated',
    quote: '₹30,000 per month',
  },
};
/** A fake provider that answers extraction requests from a list of replies, in order. */
const replies = (...texts: string[]) => {
  let call = 0;
  return createFakeProvider({
    delayMs: 0,
    script: (): FakeScript => ({ deltas: [texts[Math.min(call++, texts.length - 1)] ?? ''] }),
  });
};

describe.skipIf(!databaseUrl)('projects API (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 6 });
  const rows = async <T>(text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows as T[];

  beforeAll(async () => {
    await resetTestDatabase(url);
    const source = CATALOG_SOURCES[0];
    if (!source) throw new Error('missing source');
    await applyRun(database.db, {
      source,
      records: [
        {
          providerId: 'google',
          modelKey: MODEL.model,
          values: { input_price: '0.30', output_price: '2.50' },
        },
      ],
      skipped: 0,
      ignored: 0,
      contentSha256: 't',
      now: new Date(),
    });
  });

  afterAll(async () => {
    await database.close();
  });

  async function setup(
    provider = replies(JSON.stringify(BRIEF)),
    env: Record<string, unknown> = {},
  ) {
    const h = await createHarness(database, { env: { aiChatModel: MODEL, ...env }, provider });
    const cookie = await h.signInAs(ADMIN);
    const create = (description = DESCRIPTION) =>
      h.send('POST', '/v1/projects', { description }, cookie);
    return { h, cookie, create };
  }

  it('turns a description into a brief, questions and components, with its cost on the books', async () => {
    const { h, cookie, create } = await setup();
    const response = await create();
    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.brief.monthlyUsers).toEqual({
      value: 20000,
      origin: 'stated',
      quote: '20,000 users',
    });
    expect(body.questions.map((q: { id: string }) => q.id)).toEqual([
      'sensitiveData',
      'languages',
      'latency',
    ]);
    expect(
      body.components.map((c: { capability: string; verdict: string }) => [
        c.capability,
        c.verdict,
      ]),
    ).toEqual([
      ['chat_assistant', 'ai_needed'],
      ['summarization', 'ai_needed'],
      ['classification', 'ai_optional'],
    ]);
    const ledger = await rows<{ workflow: string; status: string }>(
      `select workflow, status from ai_spend_ledger where workflow = 'extraction'`,
    );
    expect(ledger).toEqual([{ workflow: 'extraction', status: 'settled' }]);
    // The linked conversation carries the description and the understood summary (no extra call).
    const chat = (
      await h.get(`/v1/chat/conversations/${body.project.conversationId}`, cookie)
    ).json();
    expect(chat.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant']);
    expect(chat.messages[1].content).toContain(BRIEF.summary);
    // Planning carries on in the chat: it opens with the first open question, not a form.
    expect(chat.messages[1].content).toContain(body.questions[0].prompt);
    expect(chat.project).toEqual({
      id: body.project.id,
      title: body.project.title,
      status: 'draft',
    });
    expect((await h.get('/v1/projects', cookie)).json().projects[0].id).toBe(body.project.id);
    await h.app.close();
  });

  it('a greeting is not a project: nothing is saved and the app is told to chat instead', async () => {
    const count = async (table: string) =>
      (await rows<{ n: number }>(`select count(*)::int as n from ${table}`))[0]?.n;
    const before = [await count('projects'), await count('conversations')];
    const greeting = await setup(replies('{"notAProject": true}'));
    const response = await greeting.create();
    expect([response.statusCode, response.json().error.code]).toEqual([422, 'not_a_project']);
    expect([await count('projects'), await count('conversations')]).toEqual(before);
    await greeting.h.app.close();
  });

  it('repairs once; twice invalid saves nothing and says so', async () => {
    const repaired = await setup(replies('not json', JSON.stringify(BRIEF)));
    expect((await repaired.create()).statusCode).toBe(201);
    await repaired.h.app.close();

    const before = (await rows<{ n: number }>('select count(*)::int as n from projects'))[0]?.n;
    const broken = await setup(replies('a poem', 'another poem'));
    const response = await broken.create();
    expect([response.statusCode, response.json().error.code]).toEqual([422, 'not_understood']);
    expect((await rows<{ n: number }>('select count(*)::int as n from projects'))[0]?.n).toBe(
      before,
    );
    await broken.h.app.close();
  });

  it('a busy provider and the monthly cap each refuse with nothing saved', async () => {
    const before = (await rows<{ n: number }>('select count(*)::int as n from projects'))[0]?.n;
    const busy = await setup(
      createFakeProvider({
        delayMs: 0,
        script: { deltas: ['{'], failAfter: 0, failKind: 'rate_limited' },
      }),
    );
    const response = await busy.create();
    expect([response.statusCode, response.json().error.code]).toEqual([503, 'provider_busy']);
    await busy.h.app.close();
    const capped = await setup(undefined, { aiMonthlyHardLimitUsd: '0' });
    const refused = await capped.create();
    expect([refused.statusCode, refused.json().error.code]).toEqual([429, 'ai_budget_reached']);
    await capped.h.app.close();
    expect((await rows<{ n: number }>('select count(*)::int as n from projects'))[0]?.n).toBe(
      before,
    );
  });

  it('edits are validated and marked as edited; answers and skips are recorded', async () => {
    const { h, cookie, create } = await setup();
    const { project, brief } = (await create()).json();
    const invalid = await h.send(
      'PUT',
      `/v1/projects/${project.id}/brief`,
      { brief: { ...brief, monthlyUsers: { value: -5, origin: 'stated' } } },
      cookie,
    );
    expect(invalid.statusCode).toBe(400);
    expect((await h.get(`/v1/projects/${project.id}`, cookie)).json().project.version).toBe(1);

    const edited = await h.send(
      'PUT',
      `/v1/projects/${project.id}/brief`,
      { brief: { ...brief, monthlyUsers: { value: 50000, origin: 'stated', quote: 'made up' } } },
      cookie,
    );
    expect(edited.statusCode).toBe(200);
    expect(edited.json().brief.monthlyUsers).toEqual({ value: 50000, origin: 'edited' });
    expect(edited.json().brief.budget.origin).toBe('stated');

    const answered = await h.send(
      'POST',
      `/v1/projects/${project.id}/answers`,
      {
        answers: [
          { id: 'sensitiveData', value: true },
          { id: 'languages', skip: true },
          { id: 'latency', skip: true },
        ],
      },
      cookie,
    );
    expect(answered.statusCode).toBe(200);
    expect(answered.json().brief.sensitiveData).toEqual({ value: true, origin: 'answered' });
    expect(answered.json().brief.languages).toEqual({ value: ['English'], origin: 'assumed' });
    expect(answered.json().questions).toEqual([]);
    expect(answered.json().project.version).toBe(3);
    expect(
      (
        await h.send(
          'POST',
          `/v1/projects/${project.id}/answers`,
          { answers: [{ id: 'sensitiveData', value: 'maybe' }] },
          cookie,
        )
      ).statusCode,
    ).toBe(400);

    expect(
      (await h.send('POST', `/v1/projects/${project.id}/confirm`, {}, cookie)).json().project
        .status,
    ).toBe('confirmed');
    await h.app.close();
  });

  it("another person's project is 404 everywhere; writes need our origin and a session", async () => {
    const { h, cookie, create } = await setup();
    const { project } = (await create()).json();
    const email = uniqueEmail('neighbour');
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const other = await h.signInAs(email);
    for (const response of await Promise.all([
      h.get(`/v1/projects/${project.id}`, other),
      h.send('PUT', `/v1/projects/${project.id}/brief`, { brief: { summary: 'x' } }, other),
      h.send('POST', `/v1/projects/${project.id}/answers`, { answers: [] }, other),
      h.send('POST', `/v1/projects/${project.id}/confirm`, {}, other),
      h.send('DELETE', `/v1/projects/${project.id}`, undefined, other),
    ])) {
      expect(response.statusCode).toBe(404);
    }
    expect((await h.get('/v1/projects')).statusCode).toBe(401);
    const crossSite = await h.inject({
      method: 'POST',
      url: '/v1/projects',
      headers: { origin: 'https://evil.example', cookie },
      payload: { description: 'x' },
    });
    expect(crossSite.statusCode).toBe(403);
    expect(
      (await h.send('DELETE', `/v1/projects/${project.id}`, undefined, cookie)).statusCode,
    ).toBe(204);
    await h.app.close();
  });

  it('logs never contain the description', async () => {
    const lines: string[] = [];
    const logger = createLogger({
      name: 'api',
      level: 'trace',
      destination: { write: (line: string) => void lines.push(line) },
    });
    const h = await createHarness(database, {
      env: { aiChatModel: MODEL },
      provider: replies(JSON.stringify({ ...BRIEF, summary: 'Quokkatron plan.' })),
      logger,
    });
    const cookie = await h.signInAs(ADMIN);
    await h.send(
      'POST',
      '/v1/projects',
      { description: `${DESCRIPTION} Codename Quokkatron.` },
      cookie,
    );
    await h.app.close();
    expect(lines.join('')).not.toContain('Quokkatron');
  });
});
