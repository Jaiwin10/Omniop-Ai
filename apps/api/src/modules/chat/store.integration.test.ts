import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  appendMessage,
  createConversation,
  deleteConversation,
  getConversation,
  getMessage,
  listConversations,
  renameConversation,
  setFeedback,
  truncateAfter,
  updateMessage,
} from './store';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('conversation storage (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });
  const db = database.db;
  const now = new Date('2026-12-02T12:00:00.000Z');
  let ana = { user: '', ws: '' };
  let ben = { user: '', ws: '' };

  async function person(name: string) {
    const { rows: u } = await database.pool.query(
      `insert into users (name, email, email_verified) values ($1, $2, true) returning id`,
      [name, `${name}@example.test`],
    );
    const { rows: w } = await database.pool.query(
      `insert into workspaces (name) values ('Personal') returning id`,
    );
    await database.pool.query(
      `insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'owner')`,
      [w[0].id, u[0].id],
    );
    return { user: u[0].id as string, ws: w[0].id as string };
  }

  beforeAll(async () => {
    await resetTestDatabase(url);
    ana = await person('ana');
    ben = await person('ben');
  });

  afterAll(async () => {
    await database.close();
  });

  async function conversationWith(owner: typeof ana, texts: string[], title = 'Chat') {
    const conversation = await createConversation(db, owner.ws, owner.user, title);
    const messages = [];
    for (const [i, content] of texts.entries()) {
      messages.push(
        await appendMessage(db, owner.ws, {
          conversationId: conversation.id,
          role: i % 2 === 0 ? 'user' : 'assistant',
          content,
          status: 'complete',
        }),
      );
    }
    return { conversation, messages };
  }

  it('keeps messages in order and returns them with the conversation', async () => {
    const { conversation } = await conversationWith(ana, ['Hi', 'Hello!', 'Costs?']);
    const detail = await getConversation(db, ana.ws, conversation.id, now);
    expect(detail?.messages.map((m) => [m.role, m.content])).toEqual([
      ['user', 'Hi'],
      ['assistant', 'Hello!'],
      ['user', 'Costs?'],
    ]);
  });

  it("another workspace's conversation is invisible to every operation, even by id", async () => {
    const { conversation, messages } = await conversationWith(ana, ['Private plan', 'Noted']);
    const [first] = messages;
    if (!first) throw new Error('expected a message');
    expect(await getConversation(db, ben.ws, conversation.id, now)).toBeNull();
    expect(await getMessage(db, ben.ws, first.id)).toBeNull();
    expect(await renameConversation(db, ben.ws, conversation.id, 'Mine now')).toBe(false);
    expect(await deleteConversation(db, ben.ws, conversation.id)).toBe(false);
    expect(await updateMessage(db, ben.ws, first.id, { content: 'changed' })).toBe(false);
    expect(
      await setFeedback(db, ben.ws, ben.user, first.id, { rating: 'down', comment: null }),
    ).toBe(false);
    expect(await truncateAfter(db, ben.ws, conversation.id, first.id)).toBe(0);
    await expect(
      appendMessage(db, ben.ws, {
        conversationId: conversation.id,
        role: 'user',
        content: 'sneaky',
        status: 'complete',
      }),
    ).rejects.toThrow();
    const kept = await getConversation(db, ana.ws, conversation.id, now);
    expect(kept?.conversation.title).toBe('Chat');
    expect(kept?.messages.map((m) => m.content)).toEqual(['Private plan', 'Noted']);
  });

  it('search finds words in messages and titles, only in the same workspace', async () => {
    await conversationWith(ana, ['We need a vector database for embeddings'], 'Search ideas');
    await conversationWith(ana, ['Nothing relevant'], 'Onboarding emails');
    await conversationWith(ben, ['A vector database for Ben'], 'Ben stuff');
    const byText = await listConversations(db, ana.ws, { q: 'vector database', limit: 30 });
    expect(byText.conversations.map((c) => c.title)).toEqual(['Search ideas']);
    const byTitle = await listConversations(db, ana.ws, { q: 'onboarding', limit: 30 });
    expect(byTitle.conversations.map((c) => c.title)).toEqual(['Onboarding emails']);
  });

  it('lists newest first with a cursor', async () => {
    const owner = await person('cara');
    for (const title of ['one', 'two', 'three'])
      await createConversation(db, owner.ws, owner.user, title);
    const first = await listConversations(db, owner.ws, { limit: 2 });
    expect(first.conversations.map((c) => c.title)).toEqual(['three', 'two']);
    const rest = await listConversations(db, owner.ws, {
      limit: 2,
      cursor: first.nextCursor ?? '',
    });
    expect(rest.conversations.map((c) => c.title)).toEqual(['one']);
    expect(rest.nextCursor).toBeNull();
  });

  it('the cursor never skips conversations updated within the same millisecond', async () => {
    const owner = await person('dan');
    const made = [];
    for (const title of ['one', 'two', 'three']) {
      made.push(await createConversation(db, owner.ws, owner.user, title));
    }
    for (const [i, c] of made.entries()) {
      await database.pool.query('update conversations set updated_at = $2 where id = $1', [
        c.id,
        `2026-12-02 10:00:00.1231${i}0+00`,
      ]);
    }
    const first = await listConversations(db, owner.ws, { limit: 2 });
    const rest = await listConversations(db, owner.ws, {
      limit: 2,
      cursor: first.nextCursor ?? '',
    });
    expect([...first.conversations, ...rest.conversations].map((c) => c.title)).toEqual([
      'three',
      'two',
      'one',
    ]);
  });

  it('truncating removes only the later messages', async () => {
    const { conversation, messages } = await conversationWith(ana, ['a', 'b', 'c', 'd']);
    expect(await truncateAfter(db, ana.ws, conversation.id, messages[1]?.id ?? '')).toBe(2);
    const detail = await getConversation(db, ana.ws, conversation.id, now);
    expect(detail?.messages.map((m) => m.content)).toEqual(['a', 'b']);
  });

  it('a reply left streaming for over two minutes reads as interrupted', async () => {
    const { conversation } = await conversationWith(ana, ['Question']);
    const reply = await appendMessage(db, ana.ws, {
      conversationId: conversation.id,
      role: 'assistant',
      content: 'Half an ans',
      status: 'streaming',
    });
    await database.pool.query(`update messages set updated_at = $2 where id = $1`, [
      reply.id,
      new Date(now.getTime() - 3 * 60_000),
    ]);
    const detail = await getConversation(db, ana.ws, conversation.id, now);
    expect(detail?.messages.at(-1)).toMatchObject({ status: 'stopped', errorCode: 'interrupted' });
    const fresh = await getConversation(
      db,
      ana.ws,
      conversation.id,
      new Date(now.getTime() - 3 * 60_000),
    );
    expect(fresh?.messages.at(-1)).toMatchObject({ status: 'streaming' });
  });

  it('feedback is stored once per message and can change', async () => {
    const { conversation, messages } = await conversationWith(ana, ['q', 'a']);
    const reply = messages[1];
    if (!reply) throw new Error('expected a reply');
    expect(await setFeedback(db, ana.ws, ana.user, reply.id, { rating: 'up', comment: null })).toBe(
      true,
    );
    expect(
      await setFeedback(db, ana.ws, ana.user, reply.id, { rating: 'down', comment: 'Too vague' }),
    ).toBe(true);
    const detail = await getConversation(db, ana.ws, conversation.id, now);
    expect(detail?.messages[1]?.feedback).toEqual({ rating: 'down', comment: 'Too vague' });
  });

  it('rename and delete work for the owner workspace', async () => {
    const { conversation } = await conversationWith(ana, ['x']);
    expect(await renameConversation(db, ana.ws, conversation.id, 'Renamed')).toBe(true);
    expect((await getConversation(db, ana.ws, conversation.id, now))?.conversation.title).toBe(
      'Renamed',
    );
    expect(await deleteConversation(db, ana.ws, conversation.id)).toBe(true);
    expect(await getConversation(db, ana.ws, conversation.id, now)).toBeNull();
    const { rows } = await database.pool.query(
      'select count(*)::int as n from messages where conversation_id = $1',
      [conversation.id],
    );
    expect(rows[0].n).toBe(0);
  });
});
