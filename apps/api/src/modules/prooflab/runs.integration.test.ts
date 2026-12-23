import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createLogger } from '@omniop/observability';
import {
  type ByokProvider,
  collectStream,
  createFakeProvider,
  type FakeScript,
  isByokProvider,
  type ModelProvider,
} from '@omniop/providers';
import { applyRun, CATALOG_SOURCES, candidateModels } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';
import { closeOrphanedCancels, createRunner } from './runner';

const databaseUrl = process.env.DATABASE_URL;
const keyEncryptionKey = randomBytes(32).toString('base64');
const SECRET = 'sk-live-wombat-0123456789abcdef';
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;
const brief = {
  summary: 'Support.',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};
const twoCases = {
  instructions: 'Answer with the city name only.',
  maxOutputTokens: 64,
  cases: [
    { id: 'france', input: 'Capital of France?', expected: { kind: 'exact', value: 'Paris' } },
    { id: 'italy', input: 'Capital of Italy?', expected: { kind: 'exact', value: 'Rome' } },
  ],
};

type Reply = (input: string, call: number) => FakeScript;
/** Replies per model: a function of the case input and how often that model was called. */
type Replies = Record<string, Reply | undefined>;
const scripted = (replies: Replies, delayMs = 0) => {
  const calls: Record<string, number> = {};
  return (_providerId: ByokProvider) =>
    createFakeProvider({
      delayMs,
      script: (request) => {
        calls[request.model] = (calls[request.model] ?? 0) + 1;
        const input = request.turns.at(-1)?.text ?? '';
        return replies[request.model]?.(input, calls[request.model] ?? 1) ?? { deltas: ['?'] };
      },
    });
};
const capital = (input: string) => (input.includes('France') ? 'Paris' : 'Rome');

describe.skipIf(!databaseUrl)('ProofLab runs (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  // Two runnable models with usable catalog prices in the fixtures (possibly one provider).
  const picked: { providerId: ByokProvider; modelKey: string }[] = [];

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
    const all = await candidateModels(database.db, {}, new Date());
    for (const c of all) {
      if (picked.length < 2 && isByokProvider(c.providerId)) {
        picked.push({ providerId: c.providerId, modelKey: c.modelKey });
      }
    }
    if (picked.length < 2) throw new Error('fixtures need two priced runnable models');
  });
  afterAll(async () => {
    await database.close();
  });

  async function setup(
    byok: (providerId: ByokProvider) => ModelProvider,
    taskSet: object = twoCases,
  ) {
    const lines: string[] = [];
    const logger = createLogger({
      name: 'api',
      level: 'trace',
      destination: { write: (l: string) => void lines.push(l) },
    });
    const h = await createHarness(database, {
      env: { keyEncryptionKey },
      logger,
      byokProvider: byok,
    });
    const email = uniqueEmail('prover');
    const admin = await h.signInAs(ADMIN);
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const cookie = await h.signInAs(email);
    const viewer = (await h.get('/test/viewer', cookie)).json();
    const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
      title: 'Support',
      description: 'Support.',
      brief,
    });
    for (const provider of new Set(picked.map((m) => m.providerId))) {
      await h.send('PUT', `/v1/prooflab/keys/${provider}`, { apiKey: SECRET }, cookie);
    }
    await h.send('PUT', `/v1/projects/${project.id}/prooflab/set`, taskSet, cookie);
    const base = `/v1/projects/${project.id}/prooflab/runs`;
    const start = (body: object) => h.send('POST', base, body, cookie);
    const finished = async (runId: string) => {
      for (let i = 0; i < 200; i++) {
        const run = (await h.get(`${base}/${runId}`, cookie)).json();
        // Finished once the runner has stopped, not just when a cancel was asked for.
        if (run.finishedAt !== null) return run;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error('run did not finish');
    };
    return { h, cookie, base, start, finished, lines };
  }
  const both = () => picked;
  /** Scripts for the first (A) and second (B) picked model. */
  const ab = (a: Reply | undefined, b: Reply | undefined): Replies => ({
    [picked[0]?.modelKey ?? 'a']: a,
    [picked[1]?.modelKey ?? 'b']: b,
  });
  const A = () => picked[0]?.modelKey;
  const B = () => picked[1]?.modelKey;

  it('runs every case on every model and measures cost per successful result', async () => {
    const { h, cookie, start, finished, lines } = await setup(
      scripted(
        ab(
          (input) => ({ deltas: [capital(input)] }),
          (input) => ({ deltas: [`${capital(input).toLowerCase()}.`] }),
        ),
      ),
    );
    const started = await start({ models: both(), spendLimitUsd: '1' });
    expect(started.statusCode).toBe(202);
    const run = await finished(started.json().id);
    expect(run.status).toBe('done');
    expect(run.results).toHaveLength(4);
    const openai = run.summary.find((s: { modelKey: string }) => s.modelKey === A());
    const anthropic = run.summary.find((s: { modelKey: string }) => s.modelKey === B());
    expect(openai).toMatchObject({ cases: 2, passed: 2, failed: 0, errors: 0 });
    expect(Number(openai.costUsd)).toBeGreaterThan(0);
    expect(Number(openai.costPerSuccessUsd)).toBeCloseTo(Number(openai.costUsd) / 2, 9);
    expect(anthropic).toMatchObject({ passed: 0, failed: 2, costPerSuccessUsd: null });
    expect(run.spentUsd).toBe((Number(openai.costUsd) + Number(anthropic.costUsd)).toFixed(9));
    expect(run.worstCaseUsd >= run.spentUsd).toBe(true);
    const keys = (await h.get('/v1/prooflab/keys', cookie)).json().keys;
    expect(keys.every((k: { lastUsedAt: string | null }) => k.lastUsedAt !== null)).toBe(true);

    // A person's verdict overrides the automatic one.
    const wrong = run.results.find((r: { modelKey: string }) => r.modelKey === B());
    const reviewed = await h.send(
      'PATCH',
      `/v1/projects/${run.projectId}/prooflab/runs/${run.id}/results/${wrong.id}`,
      { humanPass: true },
      cookie,
    );
    expect(reviewed.statusCode).toBe(200);
    expect(
      reviewed.json().summary.find((s: { modelKey: string }) => s.modelKey === B()).passed,
    ).toBe(1);

    const exported = (await h.get('/v1/me/export', cookie)).json();
    const project = exported.workspaces[0].projects.find(
      (p: { id: string }) => p.id === run.projectId,
    );
    expect(project.proofRuns[0].results).toHaveLength(4);
    expect(JSON.stringify(exported)).not.toContain(SECRET);

    const logged = lines.join('\n');
    expect(logged).not.toContain(SECRET);
    expect(logged).not.toContain('Capital of France');
    expect(logged).not.toContain('Paris');
    await h.app.close();
  });

  it('lists priced models Omniop can run, beyond those in the options', async () => {
    const { h, cookie } = await setup(scripted({}));
    const { models: runnable } = (await h.get('/v1/prooflab/models', cookie)).json();
    expect(runnable.length).toBeGreaterThan(1);
    expect(runnable.every((m: { providerId: string }) => isByokProvider(m.providerId))).toBe(true);
    expect(runnable).toEqual(expect.arrayContaining([expect.objectContaining(picked[0])]));
    await h.app.close();
  });

  it('asks before large runs, refuses runs over the limits and models without a key', async () => {
    // 22 calls of up to 4,096 output tokens: more than USD 0.01 at any catalog price above
    // USD 0.12 per million output tokens, but under USD 1.
    const many = {
      ...twoCases,
      maxOutputTokens: 4096,
      cases: Array.from({ length: 11 }, (_, i) => ({
        id: `c${i}`,
        input: `Question ${i}?`,
        expected: { kind: 'review' },
      })),
    };
    const { h, start, finished } = await setup(scripted({}), many);
    const unconfirmed = await start({ models: both(), spendLimitUsd: '1' });
    expect(unconfirmed.statusCode).toBe(409);
    expect(unconfirmed.json().error.code).toBe('confirmation_required');
    expect(unconfirmed.json().plan).toMatchObject({ calls: 22, needsConfirmation: true });

    const over = await start({ models: both(), spendLimitUsd: '0.01', confirm: true });
    expect([over.statusCode, over.json().error.code]).toEqual([422, 'over_limits']);
    expect(over.json().plan.problems).toEqual(['over_spend_limit']);

    const google = await start({
      models: [{ providerId: 'google', modelKey: 'gemini-2.5-flash' }],
      spendLimitUsd: '1',
    });
    expect([google.statusCode, google.json().error.code]).toEqual([409, 'missing_key']);

    const confirmed = await start({ models: both(), spendLimitUsd: '1', confirm: true });
    expect(confirmed.statusCode).toBe(202);
    const run = await finished(confirmed.json().id);
    expect(run.summary[0]).toMatchObject({ cases: 11, needsReview: 11 });
    await h.app.close();
  });

  it('retries once when the provider is busy, and records an auth failure without the key', async () => {
    const { h, start, finished } = await setup(
      scripted(
        ab(
          (input, call) =>
            call === 1
              ? { deltas: ['x'], failAfter: 0, failKind: 'rate_limited' }
              : { deltas: [capital(input)] },
          () => ({ deltas: ['x'], failAfter: 0, failKind: 'auth' }),
        ),
      ),
    );
    const run = await finished((await start({ models: both(), spendLimitUsd: '1' })).json().id);
    const openai = run.results.filter((r: { modelKey: string }) => r.modelKey === A());
    expect(openai.map((r: { attempts: number }) => r.attempts)).toEqual([2, 1]);
    expect(openai.every((r: { autoPass: boolean }) => r.autoPass)).toBe(true);
    const anthropic = run.results.filter((r: { modelKey: string }) => r.modelKey === B());
    expect(
      anthropic.map((r: { status: string; errorKind: string; attempts: number }) => [
        r.status,
        r.errorKind,
        r.attempts,
      ]),
    ).toEqual([
      ['failed', 'auth', 1],
      ['failed', 'auth', 1],
    ]);
    expect(JSON.stringify(run)).not.toContain(SECRET);
    await h.app.close();
  });

  it('stops before a call that could pass the spend limit', async () => {
    // A provider that reports far more usage than any bound (100 million input tokens): the
    // first call's measured cost passes the limit, so the next call never starts.
    const greedy = (): ModelProvider => {
      const provider: ModelProvider = {
        id: 'greedy',
        async *stream() {
          yield { type: 'delta', text: 'Paris' };
          yield {
            type: 'done',
            finish: 'stop',
            usage: { inputTokens: 100_000_000, outputTokens: 0, cachedInputTokens: 0 },
          };
        },
        generate: (request) => collectStream(provider, request),
        health: async () => true,
      };
      return provider;
    };
    const { h, start, finished } = await setup(greedy);
    const run = await finished(
      (await start({ models: [both()[0]], spendLimitUsd: '1' })).json().id,
    );
    expect(run.status).toBe('stopped');
    expect(run.stopReason).toMatch(/spend limit/);
    expect(run.results.map((r: { status: string }) => r.status)).toEqual(['done', 'skipped']);
    await h.app.close();
  });

  it('cancels between calls and allows one run at a time', async () => {
    const { h, cookie, base, start, finished } = await setup(
      scripted(
        ab(() => ({ deltas: ['a', 'b', 'c'] }), undefined),
        100,
      ),
    );
    const first = (await start({ models: [both()[0]], spendLimitUsd: '1' })).json();
    const second = await start({ models: [both()[0]], spendLimitUsd: '1' });
    expect([second.statusCode, second.json().error.code]).toEqual([409, 'run_in_progress']);
    expect((await h.send('POST', `${base}/${first.id}/cancel`, {}, cookie)).statusCode).toBe(200);
    const cancelled = await finished(first.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.results.some((r: { status: string }) => r.status === 'skipped')).toBe(true);

    const outsider = await h.signInAs(ADMIN);
    expect((await h.get(`${base}/${first.id}`, outsider)).statusCode).toBe(404);
    await h.app.close();
  });

  // KI-55: a run outlives the process that started it.
  it('hands a run over when its instance shuts down, and another instance finishes it', async () => {
    const byok = scripted(
      ab((input) => ({ deltas: [capital(input)] }), undefined),
      150,
    );
    const first = await setup(byok);
    const run = (await first.start({ models: [both()[0]], spendLimitUsd: '1' })).json();
    // Let the first call begin, then stop this instance mid-run.
    await new Promise((resolve) => setTimeout(resolve, 50));
    await first.h.app.close();
    const handedOver = (
      await database.pool.query(
        'select status, lease_owner, finished_at from proof_runs where id = $1',
        [run.id],
      )
    ).rows[0];
    expect(handedOver).toMatchObject({ status: 'running', lease_owner: null, finished_at: null });

    const second = await createHarness(database, {
      env: { keyEncryptionKey },
      byokProvider: byok,
      resumeRunsEveryMs: 50,
    });
    await second.app.ready();
    const done = await (async () => {
      for (let i = 0; i < 200; i++) {
        const { rows } = await database.pool.query(
          'select status, finished_at, spent_usd from proof_runs where id = $1',
          [run.id],
        );
        if (rows[0]?.finished_at) return rows[0];
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error('run was not resumed');
    })();
    expect(done.status).toBe('done');
    const results = await database.pool.query(
      'select status, auto_pass, cost_usd from proof_results where run_id = $1 order by position',
      [run.id],
    );
    expect(results.rows.map((r) => [r.status, r.auto_pass])).toEqual([
      ['done', true],
      ['done', true],
    ]);
    // Spend is exactly what the finished calls cost: the abandoned call's reservation was returned.
    const measured = results.rows.reduce((sum, r) => sum + Number(r.cost_usd), 0);
    expect(Number(done.spent_usd)).toBeCloseTo(measured, 9);
    await second.app.close();
  });

  it('resumes a run whose instance crashed once its lease lapses, counting the lost call', async () => {
    const byok = scripted(
      ab((input) => ({ deltas: [capital(input)] }), undefined),
      0,
    );
    const { h, start, base, cookie } = await setup(byok);
    const run = (await start({ models: [both()[0]], spendLimitUsd: '1' })).json();
    // Wait for it to finish normally, then rewind it to look like a crash mid-way.
    for (let i = 0; i < 200; i++) {
      if ((await h.get(`${base}/${run.id}`, cookie)).json().finishedAt) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await h.app.close();
    await database.pool.query(
      `update proof_results set status = 'pending', output = null, auto_pass = null, cost_usd = '0'
       where run_id = $1 and position = 1`,
      [run.id],
    );
    await database.pool.query(
      `update proof_runs set status = 'running', finished_at = null, spent_usd = '0.5',
         lease_owner = 'crashed', lease_expires_at = now() + interval '300 milliseconds'
       where id = $1`,
      [run.id],
    );
    const other = await createHarness(database, {
      env: { keyEncryptionKey },
      byokProvider: byok,
      resumeRunsEveryMs: 50,
    });
    await other.app.ready();
    // Not before the lease lapses.
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(
      (await database.pool.query('select lease_owner from proof_runs where id = $1', [run.id]))
        .rows[0].lease_owner,
    ).toBe('crashed');
    for (let i = 0; i < 200; i++) {
      const { rows } = await database.pool.query(
        'select status, finished_at, spent_usd from proof_runs where id = $1',
        [run.id],
      );
      if (rows[0]?.finished_at) {
        expect(rows[0].status).toBe('done');
        // The reservation left by the crashed call stays counted: spend is never understated.
        expect(Number(rows[0].spent_usd)).toBeGreaterThan(0.5);
        await other.app.close();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('run was not resumed');
  });

  it('closes a run cancelled while nobody was executing it', async () => {
    const byok = scripted(
      ab(() => ({ deltas: ['x'] }), undefined),
      0,
    );
    const { h, start } = await setup(byok);
    const run = (await start({ models: [both()[0]], spendLimitUsd: '1' })).json();
    await h.app.close();
    await database.pool.query(
      "update proof_results set status = 'pending' where run_id = $1 and position = 1",
      [run.id],
    );
    await database.pool.query(
      `update proof_runs set status = 'cancelled', finished_at = null, lease_owner = null,
         lease_expires_at = null where id = $1`,
      [run.id],
    );
    const other = await createHarness(database, {
      env: { keyEncryptionKey },
      resumeRunsEveryMs: 50,
    });
    await other.app.ready();
    for (let i = 0; i < 100; i++) {
      const { rows } = await database.pool.query(
        'select finished_at from proof_runs where id = $1',
        [run.id],
      );
      if (rows[0]?.finished_at) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const results = await database.pool.query(
      'select status from proof_results where run_id = $1 order by position',
      [run.id],
    );
    expect(results.rows.at(-1)?.status).toBe('skipped');
    await other.app.close();
  });

  it('never shows a cancelled run as finished while one of its results is still pending', async () => {
    const byok = scripted(
      ab(() => ({ deltas: ['x'] }), undefined),
      0,
    );
    const { h, start } = await setup(byok);
    const run = (await start({ models: [both()[0]], spendLimitUsd: '1' })).json();
    await h.app.close();
    await database.pool.query(
      "update proof_results set status = 'pending' where run_id = $1 and position = 1",
      [run.id],
    );
    await database.pool.query(
      `update proof_runs set status = 'cancelled', finished_at = null, lease_owner = null,
         lease_expires_at = null where id = $1`,
      [run.id],
    );
    // Holds the run's results, so the close stops part-way: between closing the run and skipping
    // its unfinished results. Nobody may see the run finished at that point.
    const holder = await database.pool.connect();
    let closing: Promise<number> | undefined;
    try {
      await holder.query('begin');
      await holder.query('select id from proof_results where run_id = $1 for update', [run.id]);
      closing = closeOrphanedCancels(database.db, new Date());
      await new Promise((resolve) => setTimeout(resolve, 200));
      const { rows } = await database.pool.query(
        'select finished_at from proof_runs where id = $1',
        [run.id],
      );
      expect(rows[0].finished_at).toBeNull();
    } finally {
      await holder.query('commit');
      holder.release();
      await closing;
    }
    const after = await database.pool.query(
      `select r.finished_at, array_agg(p.status order by p.position) as statuses
       from proof_runs r join proof_results p on p.run_id = r.id
       where r.id = $1 group by r.finished_at`,
      [run.id],
    );
    expect(after.rows[0].finished_at).not.toBeNull();
    expect(after.rows[0].statuses.at(-1)).toBe('skipped');
  });

  // KI-107: a shutdown while the poller's claim is in flight must not start that run afterwards.
  it('hands back a run claimed by the poller while its instance shuts down', async () => {
    const byok = scripted(
      ab(() => ({ deltas: ['x'] }), undefined),
      0,
    );
    const { h, start, finished } = await setup(byok);
    const run = (await start({ models: [both()[0]], spendLimitUsd: '1' })).json();
    await finished(run.id);
    await h.app.close();
    await database.pool.query(
      `update proof_runs set status = 'running', finished_at = null, stop_reason = null,
         lease_owner = null, lease_expires_at = null where id = $1`,
      [run.id],
    );

    // The claim's `for update skip locked` skips locked rows instead of waiting, so a row lock
    // cannot hold it. This trigger makes any update that takes the lease wait on an advisory lock
    // held here, pausing the claim mid-query; every update of the run is logged.
    const LOCK = 7_107_001;
    const holder = await database.pool.connect();
    try {
      await holder.query('create table ki107_lease_log (seq serial, owner text)');
      await holder.query(`
        create function ki107_gate() returns trigger language plpgsql as $$
        begin
          if new.lease_owner is not null then perform pg_advisory_xact_lock_shared(${LOCK}); end if;
          insert into ki107_lease_log (owner) values (new.lease_owner);
          return new;
        end $$`);
      await holder.query(
        'create trigger ki107_gate before update on proof_runs for each row execute function ki107_gate()',
      );
      await holder.query('select pg_advisory_lock($1)', [LOCK]);

      // No vault: if the run were launched it would be finished as stopped at once.
      const runner = createRunner({ db: database.db, vault: null, byok, now: () => new Date() });
      runner.startPolling(60_000, 1);
      const waiting = async () =>
        (
          await database.pool.query(
            "select count(*)::int as n from pg_locks where locktype = 'advisory' and not granted",
          )
        ).rows[0].n > 0;
      for (let i = 0; i < 200 && !(await waiting()); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(await waiting()).toBe(true);

      await runner.shutdown();
      await holder.query('select pg_advisory_unlock($1)', [LOCK]);

      // The claim takes the lease, then the lease is cleared again (released, or finished if run).
      const log = async () =>
        (await database.pool.query('select owner from ki107_lease_log order by seq')).rows.map(
          (r) => r.owner as string | null,
        );
      for (let i = 0; i < 200; i++) {
        const owners = await log();
        if (owners.length >= 2 && owners.at(-1) === null) break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const owners = await log();
      expect(owners[0]).not.toBeNull();
      expect(owners.at(-1)).toBeNull();
      const { rows } = await database.pool.query(
        'select status, finished_at, lease_owner from proof_runs where id = $1',
        [run.id],
      );
      // Handed back untouched for another instance, not executed after shutdown returned.
      expect(rows[0]).toMatchObject({ status: 'running', finished_at: null, lease_owner: null });
    } finally {
      await holder.query('select pg_advisory_unlock_all()');
      await holder.query('drop trigger if exists ki107_gate on proof_runs');
      await holder.query('drop function if exists ki107_gate()');
      await holder.query('drop table if exists ki107_lease_log');
      holder.release();
    }
  });

  it('runs only the examples asked for, such as the ones that went wrong', async () => {
    const { h, start, finished } = await setup(
      scripted(ab((input) => ({ deltas: [capital(input)] }), undefined)),
    );
    const started = await start({ models: both(), spendLimitUsd: '1', caseIds: ['italy'] });
    expect(started.statusCode).toBe(202);
    const run = await finished(started.json().id);
    expect(run.cases.map((c: { id: string }) => c.id)).toEqual(['italy']);
    expect(run.results).toHaveLength(2);
    const gone = await start({ models: both(), spendLimitUsd: '1', caseIds: ['spain'] });
    expect(gone.statusCode).toBe(422);
    expect(gone.json().error.code).toBe('no_cases');
    await h.app.close();
  });

  it('suggests a clearer instruction from the wrong answers, with the person’s own key', async () => {
    const asked: { system: string; text: string }[] = [];
    let advice = JSON.stringify({
      instructions: 'Answer with the capital city only, in one word.',
      why: 'One answer named a different city.',
    });
    const byok = (_providerId: ByokProvider) =>
      createFakeProvider({
        script: (request) => {
          const text = request.turns.at(-1)?.text ?? '';
          if (request.responseFormat === 'json') {
            asked.push({ system: request.system ?? '', text });
            return { deltas: [advice] };
          }
          // Model A gets Italy wrong; model B gets everything right.
          const wrong = request.model === A() && text.includes('Italy');
          return { deltas: [wrong ? 'Milan' : capital(text)] };
        },
      });
    const { h, cookie, base, start, finished, lines } = await setup(byok);
    const run = await finished((await start({ models: both(), spendLimitUsd: '1' })).json().id);
    const url = `${base}/${run.id}/advice`;
    const first = picked[0] as { providerId: string; modelKey: string };

    const ok = await h.send('POST', url, first, cookie);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({
      instructions: 'Answer with the capital city only, in one word.',
      why: 'One answer named a different city.',
      shown: 1,
    });
    expect(Number(ok.json().costUsd)).toBeGreaterThan(0);
    // The model saw the run's instruction and only the wrong answer, never the key.
    expect(asked[0]?.text).toContain('Answer with the city name only.');
    expect(asked[0]?.text).toContain('Capital of Italy?');
    expect(asked[0]?.text).toContain('Milan');
    expect(asked[0]?.text).not.toContain('Capital of France?');
    expect(JSON.stringify(asked)).not.toContain(SECRET);
    const logged = lines.join('\n');
    expect(logged).not.toContain('Milan');
    expect(logged).not.toContain(SECRET);

    advice = 'Sure, here is a better instruction.';
    const unusable = await h.send('POST', url, first, cookie);
    expect(unusable.statusCode).toBe(502);
    expect(unusable.json().error.code).toBe('advice_unusable');

    const stranger = await h.send('POST', url, { providerId: 'openai', modelKey: 'nope' }, cookie);
    expect(stranger.json().error.code).toBe('not_in_run');

    // Once the wrong answer is marked correct, there is nothing to advise on.
    const milan = run.results.find((r: { output: string | null }) => r.output === 'Milan');
    await h.send('PATCH', `${base}/${run.id}/results/${milan.id}`, { humanPass: true }, cookie);
    const nothing = await h.send('POST', url, first, cookie);
    expect(nothing.statusCode).toBe(409);
    expect(nothing.json().error.code).toBe('nothing_wrong');
    await h.app.close();
  });

  it('suggests marks for open-ended answers only after the person marked some, and measures agreement', async () => {
    const asked: string[] = [];
    let reply: ((n: number) => string) | null = null;
    const byok = (_providerId: ByokProvider) =>
      createFakeProvider({
        script: (request) => {
          const text = request.turns.at(-1)?.text ?? '';
          if (request.responseFormat !== 'json') return { deltas: [`Sorry about ${text}`] };
          asked.push(text);
          const n = text.match(/^Answer \d+$/gm)?.length ?? 0;
          return { deltas: [reply ? reply(n) : verdicts(n)] };
        },
      });
    const verdicts = (n: number) =>
      JSON.stringify({
        verdicts: Array.from({ length: n }, (_, i) => ({ n: i + 1, pass: true, why: 'Polite.' })),
      });
    const { h, cookie, base, start, finished, lines } = await setup(byok, {
      instructions: 'Reply to the customer.',
      maxOutputTokens: 64,
      cases: ['late', 'broken', 'lost'].map((id) => ({
        id,
        input: `parcel ${id}`,
        expected: { kind: 'review' },
      })),
    });
    const run = await finished((await start({ models: both(), spendLimitUsd: '1' })).json().id);
    const url = `${base}/${run.id}/judge`;
    const body = { ...picked[0], criteria: 'Says sorry' };
    const mark = async (i: number, json: object) =>
      (
        await h.send('PATCH', `${base}/${run.id}/results/${run.results[i].id}`, json, cookie)
      ).json();

    await mark(0, { humanPass: true });
    await mark(1, { humanPass: true });
    // Accepting a suggestion is not the person's own judgement: it does not count as the third.
    const accepted = await mark(2, { humanPass: true, suggested: true });
    expect(accepted.results[2]).toMatchObject({
      humanPass: true,
      reason: 'AI suggestion you accepted',
    });
    expect((await h.send('POST', url, body, cookie)).json().error.code).toBe('mark_first');
    expect(asked).toHaveLength(0);

    // Marked again by hand, it is their own; and they disagree with the model on it.
    const own = await mark(2, { humanPass: false });
    expect(own.results[2].reason).toBe('Needs your review');
    const ok = await h.send('POST', url, body, cookie);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ compared: 3, agreed: 2 });
    expect(ok.json().suggestions.map((s: { resultId: string }) => s.resultId)).toEqual(
      [3, 4, 5].map((i) => run.results[i].id),
    );
    expect(Number(ok.json().costUsd)).toBeGreaterThan(0);
    // The judge sees neither the person's marks nor which model wrote an answer.
    for (const m of picked) expect(asked[0]).not.toContain(m.modelKey);
    expect(asked[0]).not.toMatch(/marked|humanPass/i);
    expect(asked[0]).toContain('Says sorry');
    // Suggesting changes nothing by itself.
    const after = (await h.get(`${base}/${run.id}`, cookie)).json();
    expect(after.results.filter((r: { humanPass: unknown }) => r.humanPass === null)).toHaveLength(
      3,
    );
    const logged = lines.join('\n');
    expect(logged).not.toContain('Sorry about');
    expect(logged).not.toContain(SECRET);

    reply = () => 'They all look fine to me.';
    const unusable = await h.send('POST', url, body, cookie);
    expect(unusable.statusCode).toBe(502);
    expect(unusable.json().error.code).toBe('judge_unusable');
    for (const i of [3, 4, 5]) await mark(i, { humanPass: true, suggested: true });
    expect((await h.send('POST', url, body, cookie)).json().error.code).toBe('nothing_to_mark');
    await h.app.close();
  });

  it('lists earlier tests with what each model got right, a person’s mark first', async () => {
    const { h, cookie, base, start, finished } = await setup(
      scripted(
        ab(
          (input) => ({ deltas: [capital(input)] }),
          () => ({ deltas: ['Paris'] }),
        ),
      ),
    );
    expect((await h.get(base, cookie)).json()).toEqual({ runs: [] });
    const first = await finished((await start({ models: both(), spendLimitUsd: '1' })).json().id);
    const second = await finished(
      (await start({ models: both(), caseIds: ['italy'], spendLimitUsd: '1' })).json().id,
    );
    const wrong = first.results.find((r: { autoPass: boolean }) => r.autoPass === false);
    await h.send('PATCH', `${base}/${first.id}/results/${wrong.id}`, { humanPass: true }, cookie);
    const { runs } = (await h.get(base, cookie)).json();
    expect(runs.map((r: { id: string }) => r.id)).toEqual([second.id, first.id]);
    expect(runs.map((r: { cases: number }) => r.cases)).toEqual([1, 2]);
    const passed = (i: number) => runs[i].models.map((m: { passed: number }) => m.passed);
    expect(passed(0)).toEqual([1, 0]);
    expect(passed(1)).toEqual([2, 2]);
    await h.app.close();
  });
});
