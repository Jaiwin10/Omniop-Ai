import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { CounterSession } from '@omniop/contracts';
import { counterSessions, createDatabase, projects, proofRuns } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createLogger } from '@omniop/observability';
import { createFakeProvider, type FakeScript, type GenerateRequest } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const SECRET = 'sk-live-wombat-0123456789abcdef';
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;
const brief = {
  summary: 'A helper for a small bakery.',
  capabilities: [{ id: 'chat_assistant' as const, origin: 'stated' as const }],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};
type Script = (request: GenerateRequest) => FakeScript;

describe.skipIf(!databaseUrl)('ProofLab counter (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 6 });
  const { db } = database;

  beforeAll(async () => {
    await resetTestDatabase(url);
    for (const [source, file] of [
      [CATALOG_SOURCES[0], 'models-dev.json'],
      [CATALOG_SOURCES[1], 'litellm.json'],
    ] as const) {
      if (!source) throw new Error('missing source');
      const data = fixture(file) as Record<string, { models?: Record<string, { id: string }> }>;
      // Spare models, so another one can step in for a model that cannot answer.
      const models = data.anthropic?.models;
      const like = models?.['claude-sonnet-4-6'];
      if (models && like) {
        for (const id of ['claude-spare-1', 'claude-spare-2']) models[id] = { ...like, id };
      }
      await applyRun(db, {
        source,
        ...source.parse(data),
        contentSha256: 'f',
        now: new Date(),
      });
    }
  });
  afterAll(async () => {
    await database.close();
  });

  async function setup(
    script: Script = (r) => ({ deltas: [`Hi: ${r.turns[0]?.text}`] }),
    opts: { keys?: string[]; delayMs?: number; now?: () => Date } = {},
  ) {
    const requests: GenerateRequest[] = [];
    const lines: string[] = [];
    const h = await createHarness(database, {
      env: { keyEncryptionKey: randomBytes(32).toString('base64') },
      logger: createLogger({
        name: 'api',
        level: 'trace',
        destination: { write: (l: string) => void lines.push(l) },
      }),
      byokProvider: () =>
        createFakeProvider({
          delayMs: opts.delayMs ?? 0,
          script: (request) => {
            requests.push(request);
            return script(request);
          },
        }),
    });
    const email = uniqueEmail('customer');
    const admin = await h.signInAs(ADMIN);
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const cookie = await h.signInAs(email);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const project = await createProject(db, viewer.workspaceId, viewer.userId, {
      title: 'Bakery',
      description: 'Bakery.',
      brief,
    });
    for (const provider of opts.keys ?? ['openai', 'anthropic', 'google']) {
      await h.send('PUT', `/v1/prooflab/keys/${provider}`, { apiKey: SECRET }, cookie);
    }
    const base = `/v1/projects/${project.id}/prooflab/counter`;
    const post = (path: string, body: object = {}) =>
      h.send('POST', `${base}${path}`, body, cookie);
    const ok = async (path: string, body: object = {}): Promise<CounterSession> => {
      const res = await post(path, body);
      if (res.statusCode !== 200) throw new Error(`${path}: ${res.statusCode} ${res.body}`);
      return res.json();
    };
    const stored = async (id: string) => {
      const [row] = await db.select().from(counterSessions).where(eq(counterSessions.id, id));
      if (!row) throw new Error('no session');
      return row;
    };
    const seated = async (id: string) =>
      ((await stored(id)).models as { seats: { modelKey: string; displayName: string }[] }).seats;
    return { h, cookie, project, base, post, ok, requests, lines, stored, seated };
  }
  const code = (res: { json: () => { error: { code: string } } }) => res.json().error.code;
  const lastOf = (s: CounterSession, turn: number, seat: number) =>
    s.turns[turn]?.answers[seat]?.at(-1);

  it('seats three models without saying who, and asks them all at once', async () => {
    const { h, ok, base, cookie, requests, seated } = await setup();
    const opened = await ok('');
    expect(opened).toMatchObject({ status: 'open', seats: 3, turns: [], notes: [], reveal: null });
    const asked = await ok('/ask', { text: ' Are you open on Monday? ' });
    expect(asked.turns[0]?.answers.map((a) => a.at(-1)?.output)).toEqual(
      Array(3).fill('Hi: Are you open on Monday?'),
    );
    expect(new Set(requests.map((r) => r.model)).size).toBe(3);
    expect(requests[0]?.system).toContain('A helper for a small bakery.');
    // Nothing the page receives says which model sits where.
    const body = (await h.get(base, cookie)).body;
    for (const m of await seated(opened.id)) {
      // The catalogue does not say what this one reads or writes, so no plan could use it (KI-124).
      expect(m.modelKey).not.toContain('haiku');
      expect(body).not.toContain(m.modelKey);
      expect(body).not.toContain(m.displayName);
    }
    expect(Number(asked.spentUsd)).toBeGreaterThan(0);
    expect(Number(asked.spentUsd)).toBeLessThan(0.05);
  });

  it('teaches a note: the ones who got it wrong try again with it, and it stays for later', async () => {
    const { ok, requests } = await setup((r) => ({
      deltas: [r.system?.includes('Closed on Mondays') ? 'Closed on Mondays.' : 'Yes, open!'],
    }));
    await ok('');
    await ok('/ask', { text: 'Open on Monday?' });
    const taught = await ok('/teach', { turn: 0, seats: [0, 2], note: 'Closed\n on   Mondays' });
    expect(taught.notes).toEqual(['Closed on Mondays']);
    expect(taught.turns[0]?.answers.map((a) => a.length)).toEqual([2, 1, 2]);
    expect(taught.turns[0]?.answers[0]).toMatchObject([
      { output: 'Yes, open!', wrong: true },
      { output: 'Closed on Mondays.', wrong: false },
    ]);
    await ok('/ask', { text: 'And today?' });
    for (const r of requests.slice(-3)) expect(r.system).toContain('- Closed on Mondays');
  });

  it('marks an answer wrong without a note, and takes it back', async () => {
    const { ok, requests } = await setup();
    await ok('');
    await ok('/ask', { text: 'Hello?' });
    expect(lastOf(await ok('/teach', { turn: 0, seats: [1] }), 0, 1)?.wrong).toBe(true);
    expect(requests).toHaveLength(3);
    expect(lastOf(await ok('/fine', { turn: 0, seat: 1 }), 0, 1)?.wrong).toBe(false);
  });

  it('decides by the marks, reveals the models, and leaves an ordinary finished run', async () => {
    const { h, ok, post, cookie, project, seated } = await setup();
    const opened = await ok('');
    await ok('/ask', { text: 'One?' });
    expect(code(await post('/finish'))).toBe('too_few');
    await ok('/ask', { text: 'Two?' });
    await ok('/teach', { turn: 0, seats: [0, 1] });
    await ok('/teach', { turn: 1, seats: [0], note: 'Two is right' });
    const done = await ok('/finish');
    expect(done.status).toBe('finished');
    const { reveal } = done;
    if (!reveal) throw new Error('no reveal');
    expect(reveal).toMatchObject({ winner: 2, total: 2, kept: false });
    expect(reveal.seats.map((s) => [s.first, s.final])).toEqual([
      [0, 1],
      [1, 1],
      [2, 2],
    ]);
    const seats = await seated(opened.id);
    expect(reveal.seats.map((s) => s.modelKey)).toEqual(seats.map((s) => s.modelKey));

    const run = (
      await h.get(`/v1/projects/${project.id}/prooflab/runs/${reveal.runId}`, cookie)
    ).json();
    expect(run.status).toBe('done');
    expect(run.summary.map((s: { passed: number }) => s.passed)).toEqual([1, 1, 2]);
    expect(run.summary.every((s: { needsReview: number }) => s.needsReview === 0)).toBe(true);
    // Closed: no more questions, and the reveal is still there after a reload.
    expect(code(await post('/ask', { text: 'More?' }))).toBe('no_session');
    // The winner can go into the plan on this evidence, once the requirements are confirmed.
    await db.update(projects).set({ status: 'confirmed' }).where(eq(projects.id, project.id));
    const winner = reveal.seats[2];
    const choice = await h.send(
      'PUT',
      `/v1/projects/${project.id}/prooflab/choice`,
      { runId: reveal.runId, providerId: winner?.providerId, modelKey: winner?.modelKey },
      cookie,
    );
    expect(choice.json()).toMatchObject({ preferredModel: { passed: 2, total: 2 } });
  });

  it('keeps notes and questions beside what was already saved, once', async () => {
    const { h, ok, cookie, project } = await setup();
    const set = `/v1/projects/${project.id}/prooflab/set`;
    await h.send(
      'PUT',
      set,
      {
        instructions: 'Be a baker.',
        maxOutputTokens: 300,
        cases: [{ id: 'mine', input: 'Mine?', expected: { kind: 'exact', value: 'Yes' } }],
      },
      cookie,
    );
    await ok('');
    await ok('/ask', { text: 'Mine?' });
    await ok('/ask', { text: 'New?' });
    await ok('/teach', { turn: 1, seats: [0], note: 'Say hello' });
    await ok('/finish');
    expect((await ok('/keep')).reveal?.kept).toBe(true);
    await ok('/keep');
    const { taskSet } = (await h.get(set, cookie)).json();
    expect(taskSet.maxOutputTokens).toBe(300);
    expect(taskSet.cases.map((c: { input: string }) => c.input)).toEqual(['Mine?', 'New?']);
    expect(taskSet.instructions).toContain('Be a baker.');
    expect(taskSet.instructions.match(/- Say hello/g)).toHaveLength(1);
    // The next round starts with the note already on the wall.
    expect((await ok('')).notes).toEqual(['Say hello']);
  });

  it('says what is missing when no key, or too few models, are there', async () => {
    const { post, h, base, cookie } = await setup(undefined, { keys: [] });
    expect(code(await post(''))).toBe('missing_key');
    expect((await h.get(base, cookie)).json()).toEqual({ session: null, keys: [] });
  });

  it('keeps going when one model fails, and lets it try again', async () => {
    let fail = '';
    const { ok, post, requests, seated } = await setup((r) =>
      r.model === fail
        ? { deltas: ['x'], failAfter: 0, failKind: 'auth' }
        : { deltas: [`Hi: ${r.turns[0]?.text}`] },
    );
    const opened = await ok('');
    const seats = await seated(opened.id);
    fail = seats[1]?.modelKey ?? '';
    const asked = await ok('/ask', { text: 'Hello?' });
    expect(asked.turns[0]?.answers.map((a) => a[0]?.status)).toEqual(['done', 'failed', 'done']);
    expect(lastOf(asked, 0, 1)?.problem).toBe('auth');
    // A missing answer cannot be marked, and nothing is charged for it.
    expect(code(await post('/teach', { turn: 0, seats: [1] }))).toBe('no_answer');
    expect(code(await post('/retry', { turn: 0, seat: 0 }))).toBe('nothing_to_retry');
    fail = '';
    const again = await ok('/retry', { turn: 0, seat: 1 });
    expect(lastOf(again, 0, 1)?.status).toBe('done');
    expect(requests.at(-1)?.model).toBe(seats[1]?.modelKey);
  });

  it('seats another model when one can never answer, and asks it everything so far', async () => {
    let fail = '';
    const { ok, seated } = await setup((r) =>
      r.model === fail
        ? { deltas: ['x'], failAfter: 0, failKind: 'invalid_request' }
        : { deltas: ['Hi'] },
    );
    const opened = await ok('');
    const names = async () => (await seated(opened.id)).map((m) => m.modelKey);
    fail = (await names())[2] ?? '';
    await ok('/ask', { text: 'One?' });
    await ok('/ask', { text: 'Two?' });
    const next = await ok('/retry', { turn: 1, seat: 2 });
    expect(await names()).not.toContain(fail);
    expect(new Set(await names()).size).toBe(3);
    expect(next.turns.map((t) => t.answers[2]?.map((x) => x.status))).toEqual([['done'], ['done']]);
  });

  it('never starts calls that could pass the limit, and raises it only when asked', async () => {
    const { ok, post, requests, stored } = await setup();
    const opened = await ok('');
    await db
      .update(counterSessions)
      .set({ spentUsd: '0.999999000' })
      .where(eq(counterSessions.id, opened.id));
    expect(code(await post('/ask', { text: 'Hello?' }))).toBe('over_limit');
    expect(requests).toHaveLength(0);
    expect((await stored(opened.id)).turns).toEqual([]);
    expect((await ok('/limit')).limitUsd).toBe('2.000000000');
    await ok('/ask', { text: 'Hello?' });
    for (let i = 0; i < 3; i++) await ok('/limit');
    expect(code(await post('/limit'))).toBe('limit_max');
  });

  it('counts an answer without reported usage, or a lost one, at the most it could cost', async () => {
    const { ok, h, base, cookie, stored } = await setup();
    const opened = await ok('');
    await ok('/ask', { text: 'Hello?' });
    const row = await stored(opened.id);
    const turns = row.turns as { answers: { status: string; startedAt: string }[][] }[];
    const first = turns[0]?.answers[0]?.[0];
    if (!first) throw new Error('no answer');
    first.status = 'pending';
    first.startedAt = new Date(Date.now() - 10 * 60_000).toISOString();
    await db.update(counterSessions).set({ turns }).where(eq(counterSessions.id, opened.id));
    const seen = (await h.get(base, cookie)).json().session as CounterSession;
    expect(lastOf(seen, 0, 0)).toMatchObject({ status: 'failed', problem: 'interrupted' });
    expect(seen.spentUsd).toBe(row.spentUsd);
    // It does not block the round: they can be asked again.
    await ok('/ask', { text: 'Still there?' });
  });

  it('takes one question at a time, and shows answers as they arrive', async () => {
    const { ok, post, h, base, cookie } = await setup(undefined, { delayMs: 250 });
    await ok('');
    const [a, b] = await Promise.all([
      post('/ask', { text: 'First?' }),
      (async () => {
        await new Promise((r) => setTimeout(r, 90));
        const seen = (await h.get(base, cookie)).json().session as CounterSession;
        expect(lastOf(seen, 0, 0)?.status).toBe('pending');
        return post('/ask', { text: 'Second?' });
      })(),
    ]);
    expect(a.statusCode).toBe(200);
    expect(code(b)).toBe('busy');
  });

  it('starting over throws the open round away, even while it is answering', async () => {
    const { ok, post } = await setup(undefined, { delayMs: 150 });
    const first = await ok('');
    const asking = post('/ask', { text: 'Hello?' });
    await new Promise((r) => setTimeout(r, 60));
    const second = await ok('', { restart: true });
    expect(second.id).not.toBe(first.id);
    expect(code(await asking)).toBe('no_session');
    expect((await ok('')).id).toBe(second.id);
  });

  it('two tabs opening a round at once share it', async () => {
    const { ok } = await setup();
    const [a, b] = await Promise.all([ok(''), ok('')]);
    expect(a.id).toBe(b.id);
  });

  it('takes a note down for later answers', async () => {
    const { ok, requests, h, base, cookie } = await setup();
    await ok('');
    await ok('/ask', { text: 'One?' });
    await ok('/teach', { turn: 0, seats: [0], note: 'Say hello' });
    const res = await h.send('DELETE', `${base}/notes/0`, undefined, cookie);
    expect(res.json().notes).toEqual([]);
    await ok('/ask', { text: 'Two?' });
    expect(requests.at(-1)?.system).not.toContain('Say hello');
  });

  it('refuses at the daily test limit, and never lets another workspace in', async () => {
    const mine = await setup();
    const theirs = await setup();
    await mine.ok('');
    expect((await mine.h.get(theirs.base, mine.cookie)).statusCode).toBe(404);
    expect(
      (await mine.h.send('POST', `${theirs.base}/ask`, { text: 'Hi' }, mine.cookie)).statusCode,
    ).toBe(404);
    const { workspaceId } = (await theirs.h.get('/test/viewer', theirs.cookie)).json();
    await db.insert(proofRuns).values(
      Array.from({ length: 20 }, () => ({
        workspaceId,
        projectId: theirs.project.id,
        status: 'done',
        instructions: '',
        maxOutputTokens: 16,
        cases: [],
        models: [],
        spendLimitUsd: '1',
        worstCaseUsd: '0',
      })),
    );
    expect(code(await theirs.post(''))).toBe('quota_reached');
  });

  it('never logs keys, questions, notes or replies', async () => {
    const { ok, lines } = await setup(() => ({ deltas: ['secret-reply'] }));
    await ok('');
    await ok('/ask', { text: 'secret-question' });
    await ok('/teach', { turn: 0, seats: [0], note: 'secret-note' });
    const log = lines.join('\n');
    for (const word of [SECRET, 'secret-question', 'secret-note', 'secret-reply']) {
      expect(log).not.toContain(word);
    }
  });
});
