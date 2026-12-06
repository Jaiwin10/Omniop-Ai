import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createSpendGuard } from './guard';

const databaseUrl = process.env.DATABASE_URL;

// USD 100,000 per 1M tokens = USD 0.10 per token, so one input token and one output token
// make a worst case of exactly USD 0.20.
const PER_TOKEN_TENTH = '100000';
const call = { workflow: 'chat' as const, provider: 'google', model: 'test-model' };
const one = { inputBound: 1, maxOutputTokens: 1 };
const NONE = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };

describe.skipIf(!databaseUrl)('spend guard (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 25 });
  const rows = async <T>(text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows as T[];
  let userId = '';
  let workspaceId = '';
  let clock = new Date('2026-12-15T10:00:00.000Z');

  const guard = (
    limits: Partial<{ monthlyUsd: string; userDailyUsd: string; chat: number }> = {},
  ) =>
    createSpendGuard({
      db: database.db,
      limits: {
        monthlyUsd: limits.monthlyUsd ?? '10',
        userDailyUsd: limits.userDailyUsd ?? '10',
        dailyCalls: { chat: limits.chat ?? 1000 },
      },
      now: () => clock,
    });
  const reserve = (g: ReturnType<typeof guard>, model = call.model) =>
    g.reserve({ userId, workspaceId, ...call, model, ...one });

  beforeEach(async () => {
    await resetTestDatabase(url);
    clock = new Date('2026-12-15T10:00:00.000Z');
    const source = CATALOG_SOURCES[0];
    if (!source) throw new Error('missing catalog source');
    await applyRun(database.db, {
      source,
      records: [
        {
          providerId: 'google',
          providerName: 'Google',
          modelKey: 'test-model',
          modelName: 'Test model',
          values: { input_price: PER_TOKEN_TENTH, output_price: PER_TOKEN_TENTH },
        },
      ],
      skipped: 0,
      ignored: 0,
      contentSha256: 'test',
      now: clock,
    });
    const [user] = await rows<{ id: string }>(
      `insert into users (name, email, email_verified) values ('Ana', 'ana@example.test', true) returning id`,
    );
    const [workspace] = await rows<{ id: string }>(
      `insert into workspaces (name) values ('Personal') returning id`,
    );
    userId = user?.id ?? '';
    workspaceId = workspace?.id ?? '';
  });

  afterAll(async () => {
    await database.close();
  });

  const ledgerCount = async () =>
    (await rows<{ n: number }>('select count(*)::int as n from ai_spend_ledger'))[0]?.n;

  it('reserves the worst case at registry prices', async () => {
    const result = await reserve(guard());
    expect(result).toMatchObject({ ok: true, worstCaseUsd: '0.200000000' });
    expect(result.ok && result.price).toMatchObject({
      inputPerM: PER_TOKEN_TENTH,
      basis: 'single-source',
    });
  });

  it('refuses a call that could pass the monthly cap, and records nothing', async () => {
    expect(await reserve(guard({ monthlyUsd: '0.10' }))).toEqual({
      ok: false,
      reason: 'monthly_cap',
    });
    expect(await ledgerCount()).toBe(0);
  });

  it('never passes the cap under concurrency: 20 parallel calls, room for 5', async () => {
    const g = guard({ monthlyUsd: '1.00' });
    const results = await Promise.all(Array.from({ length: 20 }, () => reserve(g)));
    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect(results.filter((r) => !r.ok && r.reason === 'monthly_cap')).toHaveLength(15);
  });

  it('settling replaces the reservation with the actual cost and frees the rest', async () => {
    const g = guard({ monthlyUsd: '0.40' });
    const first = await reserve(g);
    await reserve(g);
    expect(await reserve(g)).toEqual({ ok: false, reason: 'monthly_cap' });
    if (!first.ok) throw new Error('expected a reservation');
    expect(await g.settle(first.id, NONE)).toEqual({ actualUsd: '0.000000000' });
    expect((await reserve(g)).ok).toBe(true);
  });

  it('records the actual cost, marked when it is an estimate', async () => {
    const g = guard();
    const r = await reserve(g);
    if (!r.ok) throw new Error('expected a reservation');
    await g.settle(
      r.id,
      { inputTokens: 3, outputTokens: 2, cachedInputTokens: 0 },
      { estimated: true },
    );
    const [row] = await rows<Record<string, unknown>>('select * from ai_spend_ledger');
    expect(row).toMatchObject({
      status: 'settled',
      actual_usd: '0.500000000',
      input_tokens: 3,
      output_tokens: 2,
      estimated: true,
    });
  });

  it('a failed call without usage costs nothing', async () => {
    const g = guard();
    const r = await reserve(g);
    if (!r.ok) throw new Error('expected a reservation');
    await g.fail(r.id, null);
    const [row] = await rows<Record<string, unknown>>(
      'select status, actual_usd from ai_spend_ledger',
    );
    expect(row).toEqual({ status: 'failed', actual_usd: '0.000000000' });
  });

  it('limits each person per UTC day, and the limit resets the next day', async () => {
    const g = guard({ userDailyUsd: '0.40' });
    await reserve(g);
    await reserve(g);
    expect(await reserve(g)).toEqual({ ok: false, reason: 'user_daily' });
    clock = new Date('2026-12-16T00:00:01.000Z');
    expect((await reserve(g)).ok).toBe(true);
  });

  it('limits calls per workflow per person per day', async () => {
    const g = guard({ chat: 2 });
    await reserve(g);
    await reserve(g);
    expect(await reserve(g)).toEqual({ ok: false, reason: 'workflow_daily' });
    clock = new Date('2026-12-16T00:00:01.000Z');
    expect((await reserve(g)).ok).toBe(true);
  });

  it('the pause switch refuses every call before anything else', async () => {
    const g = guard();
    await g.setPaused(true, userId);
    expect(await reserve(g, 'not-in-the-registry')).toEqual({ ok: false, reason: 'paused' });
    await g.setPaused(false, userId);
    expect((await reserve(g)).ok).toBe(true);
  });

  it('never calls a model the registry cannot price', async () => {
    expect(await reserve(guard(), 'not-in-the-registry')).toEqual({
      ok: false,
      reason: 'unpriced',
    });
  });

  it("last month's spend does not count against this month", async () => {
    const g = guard({ monthlyUsd: '0.20' });
    clock = new Date('2026-11-30T23:59:00.000Z');
    expect((await reserve(g)).ok).toBe(true);
    clock = new Date('2026-12-01T00:00:01.000Z');
    expect((await reserve(g)).ok).toBe(true);
  });

  it('deleting the person keeps the spend on the books', async () => {
    await reserve(guard());
    await database.pool.query('delete from users where id = $1', [userId]);
    const [row] = await rows<{ user_id: string | null; reserved_usd: string }>(
      'select user_id, reserved_usd from ai_spend_ledger',
    );
    expect(row).toEqual({ user_id: null, reserved_usd: '0.200000000' });
  });

  it('summarizes the month for admins', async () => {
    const g = guard();
    const a = await reserve(g);
    await reserve(g);
    if (!a.ok) throw new Error('expected a reservation');
    await g.settle(a.id, { inputTokens: 1, outputTokens: 0, cachedInputTokens: 0 });
    const summary = await g.summary();
    expect(summary).toMatchObject({
      month: '2026-12',
      capUsd: '10.000000000',
      spentUsd: '0.100000000',
      reservedUsd: '0.200000000',
      paused: false,
      byModel: [{ model: 'google/test-model', usd: '0.300000000', calls: 2 }],
    });
    expect(summary.byDay).toEqual([{ day: '2026-12-15', usd: '0.300000000' }]);
  });

  // KI-45: Omniop's own evaluation runs share the monthly cap but belong to no person.
  it('counts evaluation calls toward the month without a person or their daily limit', async () => {
    const g = createSpendGuard({
      db: database.db,
      limits: { monthlyUsd: '0.40', userDailyUsd: '0', dailyCalls: { evaluation: 5 } },
      now: () => clock,
    });
    const evaluate = () =>
      g.reserve({
        userId: null,
        workspaceId: null,
        workflow: 'evaluation',
        provider: 'google',
        model: 'test-model',
        ...one,
      });
    const first = await evaluate();
    expect(first.ok).toBe(true);
    expect((await evaluate()).ok).toBe(true);
    // Two worst cases of USD 0.20 fill the USD 0.40 month: the third is refused.
    expect(await evaluate()).toEqual({ ok: false, reason: 'monthly_cap' });
    const [row] = await rows<{ user_id: string | null; workflow: string }>(
      'select user_id, workflow from ai_spend_ledger limit 1',
    );
    expect(row).toEqual({ user_id: null, workflow: 'evaluation' });
    // A person's chat now meets the same cap.
    const chat = createSpendGuard({
      db: database.db,
      limits: { monthlyUsd: '0.40', userDailyUsd: '10', dailyCalls: { chat: 5 } },
      now: () => clock,
    });
    expect(await reserve(chat)).toEqual({ ok: false, reason: 'monthly_cap' });
  });

  it('limits evaluation calls per day', async () => {
    const g = createSpendGuard({
      db: database.db,
      limits: { monthlyUsd: '10', userDailyUsd: '0', dailyCalls: { evaluation: 2 } },
      now: () => clock,
    });
    const evaluate = () =>
      g.reserve({
        userId: null,
        workspaceId: null,
        workflow: 'evaluation',
        provider: 'google',
        model: 'test-model',
        ...one,
      });
    expect((await evaluate()).ok).toBe(true);
    expect((await evaluate()).ok).toBe(true);
    expect(await evaluate()).toEqual({ ok: false, reason: 'workflow_daily' });
  });
});
