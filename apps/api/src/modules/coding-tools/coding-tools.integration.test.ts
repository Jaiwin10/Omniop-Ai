import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ACCESS_KEYS_MAX } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, insertInvite, uniqueEmail } from '../../testing/harness';
import { hashKey } from './keys';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)(
  'coding tools: access keys and MCP (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 6 });
    const rows = async <T>(text: string, values: unknown[] = []) =>
      (await database.pool.query(text, values)).rows as T[];

    beforeAll(async () => {
      await resetTestDatabase(url);
      const source = CATALOG_SOURCES[0];
      if (!source) throw new Error('missing catalog source');
      await applyRun(database.db, {
        source,
        records: [
          {
            providerId: 'google',
            providerName: 'Google',
            modelKey: 'test-flash',
            values: { input_price: '0.30', output_price: '2.50', tool_call: 'true' },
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

    async function signedIn() {
      const h = await createHarness(database);
      const email = uniqueEmail('coder');
      await insertInvite(database, email);
      const cookie = await h.signInAs(email);
      return { h, email, cookie };
    }

    async function makeKey(h: Awaited<ReturnType<typeof signedIn>>['h'], cookie: string) {
      const response = await h.send('POST', '/v1/me/access-keys', { name: 'Claude Code' }, cookie);
      expect(response.statusCode).toBe(201);
      return response.json() as { key: string; accessKey: { id: string; hint: string } };
    }

    /** A real MCP client, as Claude Code or Cursor would connect, against the listening API. */
    async function connect(h: Awaited<ReturnType<typeof signedIn>>['h'], key: string) {
      const address = await h.app.listen({ port: 0, host: '127.0.0.1' });
      const client = new Client({ name: 'test-coding-tool', version: '1.0.0' });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`${address}/v1/mcp`), {
          requestInit: { headers: { authorization: `Bearer ${key}` } },
        }),
      );
      return client;
    }

    it('makes a key that is shown once and stored only as a hash', async () => {
      const { h, email, cookie } = await signedIn();
      const { key, accessKey } = await makeKey(h, cookie);
      expect(key).toMatch(/^omk_[A-Za-z0-9_-]{43}$/);
      expect(key.startsWith(accessKey.hint)).toBe(true);
      const stored = await rows<{ key_hash: string }>(
        'select k.key_hash from access_keys k join users u on u.id = k.user_id where u.email = $1',
        [email],
      );
      expect(stored).toEqual([{ key_hash: hashKey(key) }]);
      const listed = await h.get('/v1/me/access-keys', cookie);
      expect(listed.headers['cache-control']).toBe('no-store');
      expect(listed.json().keys).toMatchObject([{ name: 'Claude Code', lastUsedAt: null }]);
      expect(listed.body).not.toContain(key);
      await h.app.close();
    });

    it('refuses keys from another site and from visitors', async () => {
      const { h, cookie } = await signedIn();
      const foreign = await h.inject({
        method: 'POST',
        url: '/v1/me/access-keys',
        payload: { name: 'x' },
        headers: { origin: 'https://evil.example', cookie },
      });
      expect(foreign.statusCode).toBe(403);
      expect((await h.get('/v1/me/access-keys')).statusCode).toBe(401);
      await h.app.close();
    });

    it(`allows at most ${ACCESS_KEYS_MAX} keys at once`, async () => {
      const { h, cookie } = await signedIn();
      for (let i = 0; i < ACCESS_KEYS_MAX; i++) await makeKey(h, cookie);
      const extra = await h.send('POST', '/v1/me/access-keys', { name: 'one more' }, cookie);
      expect(extra.statusCode).toBe(409);
      expect(extra.json().error.code).toBe('too_many_keys');
      await h.app.close();
    });

    it('lets a coding tool list the tools, search the catalogue and work out a cost', async () => {
      const { h, cookie } = await signedIn();
      const { key } = await makeKey(h, cookie);
      const client = await connect(h, key);

      expect(client.getServerVersion()?.name).toBe('omniop');
      expect(client.getInstructions()).toMatch(/source and date/);
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual([
        'estimate_cost',
        'get_model',
        'search_models',
        'stress_test_cost',
      ]);
      expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);

      const search = await client.callTool({
        name: 'search_models',
        arguments: { query: 'flash' },
      });
      const found = JSON.parse((search.content as { text: string }[])[0]?.text ?? '{}');
      expect(found.models).toMatchObject([{ provider: 'google', model: 'test-flash' }]);
      expect(found.models[0].facts.input_price).toMatchObject({ value: '0.30' });

      const cost = await client.callTool({
        name: 'estimate_cost',
        arguments: {
          provider: 'google',
          model: 'test-flash',
          requestsPerMonth: 1_000_000,
          inputTokensPerRequest: 1000,
          outputTokensPerRequest: 200,
        },
      });
      // 1M × (1,000 × 0.30 + 200 × 2.50) / 1M tokens = USD 800.
      expect(JSON.parse((cost.content as { text: string }[])[0]?.text ?? '{}').perMonthUsd).toBe(
        '800.00',
      );

      const stress = await client.callTool({
        name: 'stress_test_cost',
        arguments: {
          provider: 'google',
          model: 'test-flash',
          requestsPerMonth: 1_000_000,
          inputTokensPerRequest: 1000,
          outputTokensPerRequest: 200,
          modelCallsPerRequest: { usual: 3, worst: 10 },
        },
      });
      const stressed = JSON.parse((stress.content as { text: string }[])[0]?.text ?? '{}');
      expect(stressed.perMonthUsd.asPlanned).toBe('800.00');
      expect(Number(stressed.perMonthUsd.normalMonth)).toBeGreaterThan(800);

      const missing = await client.callTool({
        name: 'get_model',
        arguments: { provider: 'nobody', model: 'nothing' },
      });
      expect(missing.isError).toBe(true);

      const [used] = await rows<{ last_used_at: Date | null }>(
        'select last_used_at from access_keys where key_hash = $1',
        [hashKey(key)],
      );
      expect(used?.last_used_at).not.toBeNull();
      // Look-ups call no AI, so nothing is added to the spend ledger.
      expect(await rows('select 1 from ai_spend_ledger')).toEqual([]);
      await client.close();
      await h.app.close();
    });

    it('refuses a missing, wrong or revoked key, and a suspended person', async () => {
      const { h, email, cookie } = await signedIn();
      const { key, accessKey } = await makeKey(h, cookie);
      const call = (authorization?: string) =>
        h.inject({
          method: 'POST',
          url: '/v1/mcp',
          payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
          headers: {
            accept: 'application/json, text/event-stream',
            ...(authorization ? { authorization } : {}),
          },
        });

      const none = await call();
      expect(none.statusCode).toBe(401);
      expect(none.headers['www-authenticate']).toMatch(/^Bearer/);
      expect((await call('Bearer omk_wrong')).statusCode).toBe(401);
      expect((await call(`Bearer ${key}`)).statusCode).toBe(200);

      const admin = await h.signInAs(ADMIN);
      const [person] = await rows<{ id: string }>('select id from users where email = $1', [email]);
      await h.send('POST', `/v1/admin/people/${person?.id}/suspend`, {}, admin);
      expect((await call(`Bearer ${key}`)).statusCode).toBe(401);
      await database.pool.query('delete from user_suspensions where user_id = $1', [person?.id]);
      expect((await call(`Bearer ${key}`)).statusCode).toBe(200);
      // Suspension ended the person's sessions, so they sign in again to revoke the key.
      const again = await h.signInAs(email);

      expect(
        (await h.send('DELETE', `/v1/me/access-keys/${accessKey.id}`, undefined, again)).statusCode,
      ).toBe(204);
      expect((await call(`Bearer ${key}`)).statusCode).toBe(401);
      expect((await h.get('/v1/me/access-keys', again)).json().keys).toEqual([]);
      await h.app.close();
    });

    it("cannot revoke someone else's key", async () => {
      const a = await signedIn();
      const { accessKey } = await makeKey(a.h, a.cookie);
      const b = await signedIn();
      expect(
        (await b.h.send('DELETE', `/v1/me/access-keys/${accessKey.id}`, undefined, b.cookie))
          .statusCode,
      ).toBe(404);
      expect((await a.h.get('/v1/me/access-keys', a.cookie)).json().keys).toHaveLength(1);
      await a.h.app.close();
      await b.h.app.close();
    });

    it('answers GET and DELETE with 405, since it keeps no sessions or streams', async () => {
      const { h } = await signedIn();
      for (const method of ['GET', 'DELETE'] as const) {
        const response = await h.inject({ method, url: '/v1/mcp' });
        expect(response.statusCode).toBe(405);
        expect(response.headers.allow).toBe('POST');
      }
      await h.app.close();
    });

    it('removes the keys when the account is deleted', async () => {
      const { h, email, cookie } = await signedIn();
      await makeKey(h, cookie);
      await database.pool.query('delete from users where email = $1', [email]);
      expect(
        await rows(
          'select 1 from access_keys k left join users u on u.id = k.user_id where u.id is null',
        ),
      ).toEqual([]);
      await h.app.close();
    });
  },
);
