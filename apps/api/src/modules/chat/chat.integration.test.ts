import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createLogger } from '@omniop/observability';
import { createFakeProvider, type GenerateRequest, type ModelProvider } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ADMIN, createHarness, WEB_ORIGIN } from '../../testing/harness';
import { FINAL_ROUND_NOTE, FINISHING_ROUND_NOTE } from './stream';

const databaseUrl = process.env.DATABASE_URL;
const MODEL = { provider: 'google', model: 'test-chat-model' };

type SseEvent = { event: string; data: Record<string, unknown> };
const parseSse = (payload: string): SseEvent[] =>
  payload
    .split('\n\n')
    .filter((block) => block.trim())
    .map((block) => {
      const event = /^event: (.+)$/m.exec(block)?.[1] ?? '';
      const data = /^data: (.+)$/m.exec(block)?.[1] ?? '{}';
      return { event, data: JSON.parse(data) };
    });

describe.skipIf(!databaseUrl)('chat API (requires a *_test DATABASE_URL)', () => {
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
          modelKey: MODEL.model,
          values: { input_price: '0.30', output_price: '2.50' },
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

  async function chat(
    options: {
      provider?: ModelProvider | null;
      env?: Record<string, unknown>;
      logger?: never;
    } = {},
  ) {
    const h = await createHarness(database, {
      env: { aiChatModel: MODEL, ...options.env },
      provider:
        options.provider === undefined ? createFakeProvider({ delayMs: 0 }) : options.provider,
      ...(options.logger ? { logger: options.logger } : {}),
    });
    const cookie = await h.signInAs(ADMIN);
    const create = async (text?: string) =>
      (await h.send('POST', '/v1/chat/conversations', text ? { text } : {}, cookie)).json();
    const say = (conversationId: string, text: string) =>
      h.send('POST', `/v1/chat/conversations/${conversationId}/messages`, { text }, cookie);
    const detail = async (conversationId: string) =>
      (await h.get(`/v1/chat/conversations/${conversationId}`, cookie)).json();
    return { h, cookie, create, say, detail };
  }

  it('streams a reply and keeps it, with its cost on the books', async () => {
    const { h, create, say, detail } = await chat();
    const conversation = await create('Plan a tutoring app');
    expect(conversation.title).toBe('Plan a tutoring app');
    const response = await say(conversation.id, 'Plan a tutoring app');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/^text\/event-stream/);
    expect(response.headers['cache-control']).toBe('no-cache, no-transform');
    const events = parseSse(response.payload);
    expect(events[0]?.event).toBe('start');
    expect(events.filter((e) => e.event === 'delta').length).toBeGreaterThanOrEqual(2);
    expect(events.at(-1)).toMatchObject({
      event: 'done',
      data: {
        message: {
          role: 'assistant',
          status: 'complete',
          content: 'You said: Plan a tutoring app',
        },
      },
    });
    const saved = await detail(conversation.id);
    expect(saved.messages.map((m: { role: string; status: string }) => [m.role, m.status])).toEqual(
      [
        ['user', 'complete'],
        ['assistant', 'complete'],
      ],
    );
    // The scripted stand-in answered, so the reply says so rather than naming the configured model.
    expect(saved.messages[1].model).toBe('fake/stand-in');
    const [ledger] = await rows<Record<string, unknown>>(
      `select l.status, l.actual_usd, l.input_tokens, l.output_tokens from ai_spend_ledger l
       join messages m on m.spend_id = l.id where m.id = $1`,
      [saved.messages[1].id],
    );
    // The fake reports UTF-8 bytes as tokens: input = system prompt + message, output = reply.
    expect(ledger).toMatchObject({ status: 'settled', output_tokens: 29 });
    expect(Number(ledger?.actual_usd)).toBeGreaterThan(0);
    await h.app.close();
  });

  it('a reply from the real provider is labelled with the configured model', async () => {
    const real = { ...createFakeProvider({ delayMs: 0 }), id: 'google' };
    const { h, create, say, detail } = await chat({ provider: real });
    const conversation = await create();
    await say(conversation.id, 'Hello');
    expect((await detail(conversation.id)).messages[1].model).toBe('google/test-chat-model');
    await h.app.close();
  });

  it('titles a new conversation from its first message, cut to 60 characters', async () => {
    const { h, create, say, detail } = await chat();
    const conversation = await create();
    expect(conversation.title).toBe('New chat');
    const long = `${'word '.repeat(20)}end`;
    await say(conversation.id, long);
    expect((await detail(conversation.id)).conversation.title).toBe(long.slice(0, 60).trim());
    await h.app.close();
  });

  it('a provider failure ends the reply as failed, and regenerate completes it', async () => {
    let fail = true;
    const provider = createFakeProvider({
      delayMs: 0,
      script: () =>
        fail ? { deltas: ['Half', ' more'], failAfter: 1, failKind: 'unavailable' } : {},
    });
    const { h, cookie, create, say, detail } = await chat({ provider });
    const conversation = await create('Hello');
    const events = parseSse((await say(conversation.id, 'Hello')).payload);
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { code: 'provider_busy' } });
    const failed = (await detail(conversation.id)).messages[1];
    expect(failed).toMatchObject({ status: 'failed', content: 'Half', errorCode: 'provider_busy' });
    const [spend] = await rows<{ status: string }>(
      'select l.status from ai_spend_ledger l join messages m on m.spend_id = l.id where m.id = $1',
      [failed.id],
    );
    expect(spend?.status).toBe('failed');

    fail = false;
    const retried = parseSse(
      (await h.send('POST', `/v1/chat/messages/${failed.id}/regenerate`, {}, cookie)).payload,
    );
    expect(retried.at(-1)).toMatchObject({
      event: 'done',
      data: { message: { status: 'complete' } },
    });
    const after = await detail(conversation.id);
    expect(after.messages.map((m: { content: string }) => m.content)).toEqual([
      'Hello',
      'You said: Hello',
    ]);
    await h.app.close();
  });

  it('a brief busy moment is retried quietly and the reply completes once, not twice', async () => {
    let calls = 0;
    const provider = createFakeProvider({
      delayMs: 0,
      script: () => {
        calls += 1;
        return calls === 1
          ? { deltas: ['Half', ' more'], failAfter: 1, failKind: 'rate_limited' }
          : {};
      },
    });
    const { h, create, say, detail } = await chat({ provider });
    const conversation = await create('Hello');
    const events = parseSse((await say(conversation.id, 'Hello')).payload);
    expect(events.map((e) => e.event)).toContain('rewind');
    expect(events.at(-1)).toMatchObject({
      event: 'done',
      data: { message: { status: 'complete' } },
    });
    expect((await detail(conversation.id)).messages[1]).toMatchObject({
      status: 'complete',
      content: 'You said: Hello',
    });
    expect(calls).toBe(2);
    await h.app.close();
  });

  it('a refusal is kept and explained', async () => {
    const provider = createFakeProvider({ delayMs: 0, script: { deltas: [], finish: 'refused' } });
    const { h, create, say } = await chat({ provider });
    const conversation = await create('x');
    const events = parseSse((await say(conversation.id, 'x')).payload);
    expect(events.at(-1)).toMatchObject({
      event: 'done',
      data: { message: { status: 'refused', errorCode: 'reply_refused' } },
    });
    await h.app.close();
  });

  it('an empty reply is not shown as an answer: it fails and can be tried again', async () => {
    const provider = createFakeProvider({ delayMs: 0, script: { deltas: [' '], finish: 'stop' } });
    const stream = vi.spyOn(provider, 'stream');
    const { h, create, say, detail } = await chat({ provider });
    const conversation = await create('x');
    const events = parseSse((await say(conversation.id, 'x')).payload);
    // Tried once more before it fails (KI-109).
    expect(stream).toHaveBeenCalledTimes(2);
    expect(events.at(-1)).toMatchObject({ event: 'error', data: { code: 'provider_failed' } });
    const saved = await detail(conversation.id);
    expect(saved.messages.at(-1)).toMatchObject({ status: 'failed', errorCode: 'provider_failed' });
    await h.app.close();
  });

  it('at the monthly cap nothing is called or saved', async () => {
    const provider = createFakeProvider({ delayMs: 0 });
    const stream = vi.spyOn(provider, 'stream');
    const { h, create, say, detail } = await chat({
      provider,
      env: { aiMonthlyHardLimitUsd: '0' },
    });
    const conversation = await create('x');
    const response = await say(conversation.id, 'x');
    expect(response.statusCode).toBe(429);
    expect(response.json().error.code).toBe('ai_budget_reached');
    expect(stream).not.toHaveBeenCalled();
    expect((await detail(conversation.id)).messages).toEqual([]);
    await h.app.close();
  });

  it('the pause switch and a missing provider each say so', async () => {
    const paused = await chat();
    await database.pool.query(
      `insert into app_settings (key, value) values ('ai.paused', 'true'::jsonb)
       on conflict (key) do update set value = excluded.value`,
    );
    const conversation = await paused.create('x');
    const response = await paused.say(conversation.id, 'x');
    expect([response.statusCode, response.json().error.code]).toEqual([503, 'ai_paused']);
    await database.pool.query(`delete from app_settings where key = 'ai.paused'`);
    await paused.h.app.close();

    const none = await chat({ provider: null });
    const other = await none.create('x');
    const unavailable = await none.say(other.id, 'x');
    expect([unavailable.statusCode, unavailable.json().error.code]).toEqual([
      503,
      'ai_unavailable',
    ]);
    await none.h.app.close();
  });

  it('editing a message replaces what followed and replies to the new text', async () => {
    const { h, cookie, create, say, detail } = await chat();
    const conversation = await create('First');
    await say(conversation.id, 'First');
    await say(conversation.id, 'Second');
    const before = await detail(conversation.id);
    const first = before.messages[0];
    const events = parseSse(
      (
        await h.send(
          'POST',
          `/v1/chat/messages/${first.id}/edit`,
          { text: 'First, edited' },
          cookie,
        )
      ).payload,
    );
    expect(events.at(-1)).toMatchObject({ event: 'done' });
    const after = await detail(conversation.id);
    expect(after.messages.map((m: { content: string }) => m.content)).toEqual([
      'First, edited',
      'You said: First, edited',
    ]);
    await h.app.close();
  });

  it('search, rename, feedback and delete', async () => {
    const { h, cookie, create, say, detail } = await chat();
    const conversation = await create('Pricing for embeddings');
    await say(conversation.id, 'Pricing for embeddings');
    const found = (await h.get('/v1/chat/conversations?q=embeddings', cookie)).json();
    expect(found.conversations.map((c: { id: string }) => c.id)).toContain(conversation.id);
    expect(
      (
        await h.send(
          'PATCH',
          `/v1/chat/conversations/${conversation.id}`,
          { title: 'Renamed' },
          cookie,
        )
      ).statusCode,
    ).toBe(200);
    const reply = (await detail(conversation.id)).messages[1];
    expect(
      (await h.send('PUT', `/v1/chat/messages/${reply.id}/feedback`, { rating: 'up' }, cookie))
        .statusCode,
    ).toBe(204);
    expect((await detail(conversation.id)).messages[1].feedback).toEqual({
      rating: 'up',
      comment: null,
    });
    expect(
      (await h.send('DELETE', `/v1/chat/conversations/${conversation.id}`, undefined, cookie))
        .statusCode,
    ).toBe(204);
    expect((await h.get(`/v1/chat/conversations/${conversation.id}`, cookie)).statusCode).toBe(404);
    await h.app.close();
  });

  it("another person's conversation and messages are 404 everywhere", async () => {
    const owner = await chat();
    const conversation = await owner.create('Mine');
    await owner.say(conversation.id, 'Mine');
    const message = (await owner.detail(conversation.id)).messages[1];
    const h = owner.h;
    const email = `other-${Date.now()}@example.test`;
    await h.send('POST', '/v1/admin/invites', { email }, owner.cookie);
    const other = await h.signInAs(email);
    const id = conversation.id;
    const attempts = [
      h.get(`/v1/chat/conversations/${id}`, other),
      h.send('POST', `/v1/chat/conversations/${id}/messages`, { text: 'hi' }, other),
      h.send('PATCH', `/v1/chat/conversations/${id}`, { title: 'x' }, other),
      h.send('DELETE', `/v1/chat/conversations/${id}`, undefined, other),
      h.send('POST', `/v1/chat/messages/${message.id}/regenerate`, {}, other),
      h.send('POST', `/v1/chat/messages/${message.id}/edit`, { text: 'x' }, other),
      h.send('PUT', `/v1/chat/messages/${message.id}/feedback`, { rating: 'down' }, other),
    ];
    for (const response of await Promise.all(attempts)) expect(response.statusCode).toBe(404);
    expect((await owner.detail(id)).messages).toHaveLength(2);
    await h.app.close();
  });

  it('needs a session, and writes need our own origin', async () => {
    const { h, cookie, create } = await chat();
    expect((await h.get('/v1/chat/conversations')).statusCode).toBe(401);
    const conversation = await create('x');
    const crossSite = await h.inject({
      method: 'POST',
      url: `/v1/chat/conversations/${conversation.id}/messages`,
      headers: { origin: 'https://evil.example', cookie },
      payload: { text: 'x' },
    });
    expect(crossSite.statusCode).toBe(403);
    expect(WEB_ORIGIN).not.toBe('https://evil.example');
    await h.app.close();
  });

  it('the per-minute reply limit is per person, not per network address', async () => {
    const { h, cookie, create, say } = await chat();
    const conversation = await create('x');
    for (let i = 0; i < 20; i++) expect((await say(conversation.id, `m${i}`)).statusCode).toBe(200);
    const limited = await say(conversation.id, 'one too many');
    expect(limited.statusCode).toBe(429);
    // Someone else behind the same address (e.g. the web proxy) is not affected.
    const email = `neighbour-${Date.now()}@example.test`;
    await h.send('POST', '/v1/admin/invites', { email }, cookie);
    const other = await h.signInAs(email);
    const theirs = (await h.send('POST', '/v1/chat/conversations', { text: 'y' }, other)).json();
    const reply = await h.send(
      'POST',
      `/v1/chat/conversations/${theirs.id}/messages`,
      { text: 'y' },
      other,
    );
    expect(reply.statusCode).toBe(200);
    await h.app.close();
  });

  it('logs never contain what people wrote or what the model replied', async () => {
    const lines: string[] = [];
    const logger = createLogger({
      name: 'api',
      level: 'trace',
      destination: { write: (line: string) => void lines.push(line) },
    });
    const { h, create, say } = await chat({ logger: logger as never });
    const conversation = await create('Secret launch plan for Zephyrine');
    await say(conversation.id, 'Secret launch plan for Zephyrine');
    await h.app.close();
    const output = lines.join('');
    expect(output.length).toBeGreaterThan(0);
    expect(output).not.toContain('Zephyrine');
  });

  describe('catalogue lookups', () => {
    const lookup = {
      id: 'c1',
      name: 'get_model',
      args: { provider: 'google', model: MODEL.model },
    };

    it('looks a model up in the catalogue and answers from what it found, paying for both rounds', async () => {
      const requests: GenerateRequest[] = [];
      const provider = createFakeProvider({
        delayMs: 0,
        script: (request) => {
          requests.push(request);
          return request.turns.at(-1)?.toolResults
            ? { deltas: ['Input costs 0.30.'] }
            : { deltas: ['Let me check. '], toolCalls: [lookup] };
        },
      });
      const { h, create, say } = await chat({ provider });
      const conversation = await create();
      const events = parseSse((await say(conversation.id, 'What does it cost?')).payload);

      expect(requests).toHaveLength(2);
      expect(requests[0]?.tools?.map((t) => t.name)).toEqual([
        'search_models',
        'get_model',
        'estimate_cost',
      ]);
      const result = requests[1]?.turns.at(-1)?.toolResults?.[0];
      expect(result?.id).toBe('c1');
      expect(JSON.parse(result?.content ?? '{}')).toMatchObject({
        model: MODEL.model,
        facts: {
          input_price: {
            value: '0.30',
            status: 'single-source',
            sources: [{ source: 'models.dev' }],
          },
        },
      });
      expect(events.filter((e) => e.event === 'lookup')).toEqual([
        { event: 'lookup', data: { tool: 'get_model' } },
      ]);
      expect(events.at(-1)).toMatchObject({
        event: 'done',
        data: { message: { status: 'complete', content: 'Let me check. \n\nInput costs 0.30.' } },
      });

      const [ledger] = await rows<{ status: string; output_tokens: number }>(
        `select l.status, l.output_tokens from ai_spend_ledger l
         join messages m on m.spend_id = l.id
         where m.conversation_id = $1 and m.role = 'assistant'`,
        [conversation.id],
      );
      // Both rounds' output: "Let me check. " (14 bytes) and "Input costs 0.30." (17).
      expect(ledger).toEqual({ status: 'settled', output_tokens: 31 });
      await h.app.close();
    });

    it('after two lookup rounds and a cost-only round, the model must answer without tools', async () => {
      const requests: GenerateRequest[] = [];
      const provider = createFakeProvider({
        delayMs: 0,
        script: (request) => {
          requests.push(request);
          return { deltas: ['Still looking.'], toolCalls: [lookup] };
        },
      });
      const { h, create, say } = await chat({ provider });
      const conversation = await create();
      const events = parseSse((await say(conversation.id, 'Cheapest?')).payload);
      // Two lookup rounds, then a round that may only work out costs (KI-109), then the answer.
      expect(requests.map((r) => r.tools?.map((t) => t.name).join(',') ?? 'answer')).toEqual([
        'search_models,get_model,estimate_cost',
        'search_models,get_model,estimate_cost',
        'estimate_cost',
        'answer',
      ]);
      expect(requests[2]?.system).toContain(FINISHING_ROUND_NOTE);
      // The last round is told plainly to answer now: without it Gemini kept asking for lookups
      // it could no longer make and wrote nothing (KI-105).
      expect(requests[0]?.system).not.toContain(FINAL_ROUND_NOTE);
      expect(requests[3]?.system).toContain(FINAL_ROUND_NOTE);
      expect(events.at(-1)).toMatchObject({
        event: 'done',
        data: { message: { status: 'complete' } },
      });
      await h.app.close();
    });

    it('a reply still blank after its lookups is tried once more with the facts as text (KI-109)', async () => {
      // Seen live: a cost question used its lookups, then Gemini answered with no words.
      const requests: GenerateRequest[] = [];
      const provider = createFakeProvider({
        delayMs: 0,
        script: (request) => {
          requests.push(request);
          if (request.tools) return { deltas: [], toolCalls: [lookup] };
          const facts = request.turns.at(-1)?.text.includes('<looked-up-facts>');
          return { deltas: facts ? ['It costs USD 4 a month.'] : [''], finish: 'stop' };
        },
      });
      const { h, create, say, detail } = await chat({ provider });
      const conversation = await create();
      const events = parseSse((await say(conversation.id, 'What would it cost?')).payload);
      expect(requests.map((r) => (r.tools ? 'tools' : 'answer'))).toEqual([
        'tools',
        'tools',
        'tools',
        'answer',
        'answer',
      ]);
      const retry = requests.at(-1);
      // The retry carries no lookups it could ask to repeat: just the question and the results.
      expect(retry?.turns.some((t) => t.toolCalls || t.toolResults)).toBe(false);
      expect(retry?.turns.at(-1)?.text).toMatch(/^What would it cost\?\n\n/);
      expect(retry?.system).toContain(FINAL_ROUND_NOTE);
      expect(events.at(-1)).toMatchObject({
        event: 'done',
        data: { message: { status: 'complete', content: 'It costs USD 4 a month.' } },
      });
      expect((await detail(conversation.id)).messages.at(-1)).toMatchObject({ status: 'complete' });
      await h.app.close();
    });

    it('refuses more than three lookups at once without running any', async () => {
      const requests: GenerateRequest[] = [];
      const provider = createFakeProvider({
        delayMs: 0,
        script: (request) => {
          requests.push(request);
          return request.turns.at(-1)?.toolResults
            ? { deltas: ['Fine.'] }
            : {
                deltas: [],
                toolCalls: [1, 2, 3, 4].map((n) => ({ ...lookup, id: `c${n}` })),
              };
        },
      });
      const { h, create, say } = await chat({ provider });
      const conversation = await create();
      const events = parseSse((await say(conversation.id, 'Everything?')).payload);
      expect(events.some((e) => e.event === 'lookup')).toBe(false);
      const results = requests[1]?.turns.at(-1)?.toolResults ?? [];
      expect(results).toHaveLength(4);
      for (const r of results) expect(r.content).toMatch(/At most 3 lookups/);
      await h.app.close();
    });
  });
});

describe.skipIf(!databaseUrl)('chat streaming over a real connection', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  afterAll(async () => {
    await database.close();
  });

  it('closing the connection mid-reply keeps the partial text as stopped, settled at the worst case', async () => {
    const provider = createFakeProvider({
      delayMs: 60,
      script: { deltas: ['One ', 'two ', 'three'] },
    });
    const h = await createHarness(database, { env: { aiChatModel: MODEL }, provider });
    const cookie = await h.signInAs(ADMIN);
    const conversation = (
      await h.send('POST', '/v1/chat/conversations', { text: 'Count' }, cookie)
    ).json();
    const address = await h.app.listen({ host: '127.0.0.1', port: 0 });
    const controller = new AbortController();
    const response = await fetch(`${address}/v1/chat/conversations/${conversation.id}/messages`, {
      method: 'POST',
      headers: { origin: WEB_ORIGIN, cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'Count' }),
      signal: controller.signal,
    });
    const reader = response.body?.getReader();
    let received = '';
    while (!received.includes('event: delta')) {
      const chunk = await reader?.read();
      if (!chunk || chunk.done) break;
      received += new TextDecoder().decode(chunk.value);
    }
    controller.abort();
    await vi.waitFor(
      async () => {
        const detail = (await h.get(`/v1/chat/conversations/${conversation.id}`, cookie)).json();
        expect(detail.messages[1]).toMatchObject({ status: 'stopped', content: 'One ' });
      },
      { timeout: 3000 },
    );
    const { rows } = await database.pool.query(
      `select l.status, l.estimated, l.actual_usd = l.reserved_usd as at_worst_case
       from ai_spend_ledger l join messages m on m.spend_id = l.id
       where m.conversation_id = $1 and m.role = 'assistant'`,
      [conversation.id],
    );
    expect(rows[0]).toEqual({ status: 'settled', estimated: true, at_worst_case: true });
    await h.app.close();
  });

  // KI-38: if the API stops mid-reply, what was already streamed is not lost.
  it('saves the text so far every few seconds while a reply streams', {
    timeout: 15_000,
  }, async () => {
    const provider = createFakeProvider({
      delayMs: 700,
      script: { deltas: ['One ', 'two ', 'three ', 'four ', 'five'] },
    });
    const h = await createHarness(database, { env: { aiChatModel: MODEL }, provider });
    const cookie = await h.signInAs(ADMIN);
    const conversation = (
      await h.send('POST', '/v1/chat/conversations', { text: 'Count' }, cookie)
    ).json();
    const reply = h.send(
      'POST',
      `/v1/chat/conversations/${conversation.id}/messages`,
      { text: 'Count' },
      cookie,
    );
    const stored = async () =>
      (
        await database.pool.query<{ status: string; content: string }>(
          `select status, content from messages
           where conversation_id = $1 and role = 'assistant' order by created_at desc limit 1`,
          [conversation.id],
        )
      ).rows[0];
    await vi.waitFor(
      async () => {
        const row = await stored();
        expect(row?.status).toBe('streaming');
        expect(row?.content.length).toBeGreaterThan(0);
      },
      { timeout: 6000, interval: 100 },
    );
    const partial = await stored();
    expect('One two three four five'.startsWith(partial?.content ?? 'x')).toBe(true);
    expect((await reply).statusCode).toBe(200);
    expect(await stored()).toEqual({ status: 'complete', content: 'One two three four five' });
    await h.app.close();
  });
});
