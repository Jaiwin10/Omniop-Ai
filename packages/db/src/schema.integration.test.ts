import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from './client';
import { resetTestDatabase } from './testing';

const databaseUrl = process.env.DATABASE_URL;

/** Tables that are global by design. Every other table must belong to a workspace. */
const GLOBAL_TABLES = [
  'users',
  'sessions',
  'accounts',
  'verifications',
  'workspaces',
  'workspace_members',
  'invites',
  'waitlist_entries',
  'privacy_settings',
  'consent_events',
  // Suspensions belong to a person, not a workspace (Slice 12).
  'user_suspensions',
  // Feedback belongs to a person and is deleted with them (Slice 12).
  'feedback_notes',
  // Registry (Slice 3): public market facts, not anyone's workspace data.
  'registry_sources',
  'registry_providers',
  'registry_offerings',
  'registry_runs',
  'registry_observations',
  'registry_disputes',
  'registry_current',
  // AI spend (Slice 4): the budget ledger must outlive accounts (deleting one never refunds the cap).
  'ai_spend_ledger',
  'app_settings',
  // Rate limits: counters for hashed sessions and client addresses, pruned once their window ends.
  'rate_limits',
  // Access keys belong to a person (their coding tools), not a workspace, and go with them.
  'access_keys',
  // Exchange rates (ECB reference rates): public market facts, like the registry.
  'exchange_rates',
];

describe.skipIf(!databaseUrl)('schema (requires DATABASE_URL of a *_test database)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 2 });
  const rows = async <T>(text: string, values: unknown[] = []) =>
    (await database.pool.query(text, values)).rows as T[];

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  it('every table is either global by design or scoped to a workspace', async () => {
    const tables = await rows<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    const scoped = await rows<{ table_name: string; is_nullable: string; data_type: string }>(
      `select c.table_name, c.is_nullable, c.data_type
       from information_schema.columns c
       join information_schema.key_column_usage k
         on k.table_schema = c.table_schema and k.table_name = c.table_name and k.column_name = c.column_name
       join information_schema.referential_constraints r
         on r.constraint_schema = k.constraint_schema and r.constraint_name = k.constraint_name
       join information_schema.constraint_column_usage u
         on u.constraint_schema = r.unique_constraint_schema and u.constraint_name = r.unique_constraint_name
       where c.table_schema = 'public' and c.column_name = 'workspace_id'
         and u.table_name = 'workspaces' and r.delete_rule = 'CASCADE'`,
    );
    const isScoped = (name: string) =>
      scoped.some((c) => c.table_name === name && c.is_nullable === 'NO' && c.data_type === 'uuid');
    const names = tables.map((t) => t.table_name);
    expect(names).toContain('drafts');
    expect(names).toEqual(
      expect.arrayContaining(['ai_spend_ledger', 'app_settings', 'registry_current']),
    );
    for (const chat of [
      'conversations',
      'messages',
      'message_feedback',
      'projects',
      'project_briefs',
      'architectures',
      'architecture_nodes',
      'architecture_edges',
      'project_economics',
      'project_twins',
      'provider_keys',
      'proof_sets',
      'proof_runs',
      'proof_results',
      'watches',
      'watch_alerts',
      'handoffs',
    ]) {
      expect(isScoped(chat), chat).toBe(true);
    }
    expect(names.filter((name) => !GLOBAL_TABLES.includes(name) && !isScoped(name))).toEqual([]);
  });

  it('deleting a user removes what is theirs and keeps shared records', async () => {
    const [user] = await rows<{ id: string }>(
      `insert into users (name, email, email_verified) values ('Ana', 'ana@example.test', true) returning id`,
    );
    const userId = user?.id;
    await database.pool.query(
      `insert into sessions (expires_at, token, user_id) values (now() + interval '1 day', 'tok-1', $1)`,
      [userId],
    );
    await database.pool.query(
      `insert into accounts (account_id, provider_id, user_id) values ('g-1', 'google', $1)`,
      [userId],
    );
    const [workspace] = await rows<{ id: string }>(
      `insert into workspaces (name) values ('Personal') returning id`,
    );
    await database.pool.query(
      `insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner')`,
      [workspace?.id, userId],
    );
    await database.pool.query(
      `insert into privacy_settings (user_id, usage_learning) values ($1, true)`,
      [userId],
    );
    await database.pool.query(
      `insert into consent_events (user_id, kind, granted) values ($1, 'usage_learning', true)`,
      [userId],
    );
    const [invite] = await rows<{ id: string }>(
      `insert into invites (email, invited_by, expires_at)
       values ('ben@example.test', $1, now() + interval '30 days') returning id`,
      [userId],
    );
    await database.pool.query(
      `insert into drafts (workspace_id, key, text, updated_by) values ($1, 'welcome', 'hello', $2)`,
      [workspace?.id, userId],
    );

    await database.pool.query('delete from users where id = $1', [userId]);

    for (const table of [
      'sessions',
      'accounts',
      'workspace_members',
      'privacy_settings',
      'consent_events',
    ]) {
      const [count] = await rows<{ n: number }>(
        `select count(*)::int as n from ${table} where user_id = $1`,
        [userId],
      );
      expect(count?.n, table).toBe(0);
    }
    const [keptInvite] = await rows<{ invited_by: string | null }>(
      'select invited_by from invites where id = $1',
      [invite?.id],
    );
    expect(keptInvite?.invited_by).toBeNull();
    const [keptDraft] = await rows<{ updated_by: string | null }>(
      'select updated_by from drafts where workspace_id = $1',
      [workspace?.id],
    );
    expect(keptDraft?.updated_by).toBeNull();
  });

  it('allows one active invite per email', async () => {
    const insert = () =>
      database.pool.query(
        `insert into invites (email, expires_at) values ('cara@example.test', now() + interval '30 days') returning id`,
      );
    const first = await insert();
    await expect(insert()).rejects.toThrow(/duplicate key/);
    await database.pool.query('update invites set revoked_at = now() where id = $1', [
      first.rows[0].id,
    ]);
    await expect(insert()).resolves.toBeDefined();
  });

  it('rejects draft keys outside lower-case letters, digits and dashes', async () => {
    const [workspace] = await rows<{ id: string }>(
      `insert into workspaces (name) values ('Keys') returning id`,
    );
    await expect(
      database.pool.query(`insert into drafts (workspace_id, key, text) values ($1, '../x', '')`, [
        workspace?.id,
      ]),
    ).rejects.toThrow(/check constraint/);
  });

  it('keeps one open dispute per offering and field, and keeps every observation of a source', async () => {
    await database.pool.query(
      "insert into registry_sources (id, name, url, licence, kind) values ('test-src', 'Test', 'https://example.test', 'MIT', 'catalog')",
    );
    await database.pool.query("insert into registry_providers (id, name) values ('acme', 'Acme')");
    const [offering] = await rows<{ id: string }>(
      "insert into registry_offerings (provider_id, model_key, display_name) values ('acme', 'm1', 'M1') returning id",
    );
    const observe = (value: string) =>
      database.pool.query(
        "insert into registry_observations (offering_id, field, source_id, value) values ($1, 'input_price', 'test-src', $2)",
        [offering?.id, value],
      );
    await observe('1');
    await observe('2');
    const [history] = await rows<{ n: number }>(
      'select count(*)::int as n from registry_observations where offering_id = $1',
      [offering?.id],
    );
    expect(history?.n).toBe(2);

    const openDispute = () =>
      database.pool.query(
        "insert into registry_disputes (offering_id, field, values) values ($1, 'input_price', '[]')",
        [offering?.id],
      );
    await openDispute();
    await expect(openDispute()).rejects.toThrow(/duplicate key/);
  });
});
