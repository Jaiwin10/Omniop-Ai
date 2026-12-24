import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { appendMessage, createConversation, setFeedback } from '../chat/store';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('export and deletion (requires a *_test DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const database = createDatabase(url, { max: 4 });

  beforeAll(async () => {
    await resetTestDatabase(url);
  });

  afterAll(async () => {
    await database.close();
  });

  type Harness = Awaited<ReturnType<typeof createHarness>>;

  /**
   * A person who joined the waitlist, was invited by the admin and signed in. Each sign-in asks
   * for a code, and code requests are limited to three a minute per client address.
   */
  async function invitedMember(h: Harness, admin: string, name: string) {
    const email = uniqueEmail(name);
    await h.send('POST', '/v1/waitlist', { email, note: `${name}'s idea` });
    await h.send('POST', '/v1/admin/invites', { email }, admin);
    const cookie = await h.signInAs(email);
    const id: string = (await h.get('/v1/me', cookie)).json().user.id;
    return { email, cookie, id };
  }

  const addGoogleAccount = (userId: string) =>
    database.pool.query(
      `insert into accounts (account_id, provider_id, user_id, access_token)
       values ('google-123', 'google', $1, 'secret-access-token')`,
      [userId],
    );

  /** A conversation with a rated reply, written through the chat store. */
  async function chatAs(cookie: string, h: Harness, text: string) {
    const me = (await h.get('/v1/me', cookie)).json();
    const { rows } = await database.pool.query(
      'select workspace_id from workspace_members where user_id = $1',
      [me.user.id],
    );
    const workspaceId: string = rows[0].workspace_id;
    const conversation = await createConversation(database.db, workspaceId, me.user.id, text);
    await appendMessage(database.db, workspaceId, {
      conversationId: conversation.id,
      role: 'user',
      content: text,
      status: 'complete',
    });
    const reply = await appendMessage(database.db, workspaceId, {
      conversationId: conversation.id,
      role: 'assistant',
      content: `Reply to ${text}`,
      status: 'complete',
    });
    await setFeedback(database.db, workspaceId, me.user.id, reply.id, {
      rating: 'up',
      comment: null,
    });
    await createProject(database.db, workspaceId, me.user.id, {
      title: `Project: ${text}`,
      description: text,
      brief: {
        summary: `Brief for ${text}`,
        capabilities: [],
        integrations: [],
        constraints: [],
        skippedQuestions: [],
      },
    });
  }

  it('exports drafts, conversations, consent history and sign-in methods, and no tokens', async () => {
    const h = await createHarness(database);
    const ana = await invitedMember(h, await h.signInAs(ADMIN), 'exporter');
    await h.send('PUT', '/v1/drafts/welcome', { text: 'A tutoring marketplace' }, ana.cookie);
    await chatAs(ana.cookie, h, 'Tutoring costs');
    await h.send('PATCH', '/v1/me/privacy', { usageLearning: true }, ana.cookie);
    await addGoogleAccount(ana.id);

    const response = await h.get('/v1/me/export', ana.cookie);
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="omniop-data-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(response.headers['cache-control']).toBe('no-store');
    const document = response.json();
    expect(document.account.email).toBe(ana.email);
    expect(document.workspaces[0].drafts[0].text).toBe('A tutoring marketplace');
    expect(document.workspaces[0].conversations[0].messages[1]).toMatchObject({
      content: 'Reply to Tutoring costs',
      feedback: { rating: 'up' },
    });
    expect(document.aiUsage).toEqual([]);
    expect(document.workspaces[0].projects[0]).toMatchObject({
      title: 'Project: Tutoring costs',
      briefs: [{ version: 1, brief: { summary: 'Brief for Tutoring costs' } }],
      economics: null,
      proofSet: null,
      proofRuns: [],
      counterSessions: [],
      watch: null,
      handoffs: [],
      architectures: [],
    });
    expect(document.privacy.history).toHaveLength(1);
    expect(document.waitlist.note).toBe("exporter's idea");
    expect(document.signInMethods.map((method: { provider: string }) => method.provider)).toContain(
      'google',
    );
    expect(response.body).not.toContain('secret-access-token');
    await h.app.close();
  });

  it('deleting needs the right email and a recent sign-in', async () => {
    const h = await createHarness(database);
    const ana = await invitedMember(h, await h.signInAs(ADMIN), 'hesitant');
    const mismatch = await h.send(
      'DELETE',
      '/v1/me',
      { confirmEmail: 'someone@else.test' },
      ana.cookie,
    );
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().error.code).toBe('confirmation_mismatch');

    await database.pool.query(
      "update sessions set created_at = now() - interval '20 minutes' where user_id = $1",
      [ana.id],
    );
    const stale = await h.send('DELETE', '/v1/me', { confirmEmail: ana.email }, ana.cookie);
    expect(stale.statusCode).toBe(403);
    expect(stale.json().error.code).toBe('session_not_fresh');
    await h.app.close();
  });

  it('deletion leaves no trace of the person and leaves others untouched', async () => {
    const h = await createHarness(database);
    const admin = await h.signInAs(ADMIN);
    const ana = await invitedMember(h, admin, 'leaver');
    const ben = await invitedMember(h, admin, 'stayer');
    await h.send('PUT', '/v1/drafts/welcome', { text: "Ana's idea" }, ana.cookie);
    await h.send('PUT', '/v1/drafts/welcome', { text: "Ben's idea" }, ben.cookie);
    await chatAs(ana.cookie, h, "Ana's private chat");
    await chatAs(ben.cookie, h, "Ben's chat");
    await h.send('PATCH', '/v1/me/privacy', { usageLearning: true }, ana.cookie);
    await addGoogleAccount(ana.id);
    // An unused sign-in code keyed by the address, requested from another client address.
    const elsewhere = await createHarness(database);
    expect((await elsewhere.sendCode(ana.email)).statusCode).toBe(200);
    await elsewhere.app.close();

    const deleted = await h.send(
      'DELETE',
      '/v1/me',
      { confirmEmail: ` ${ana.email.toUpperCase()}` },
      ana.cookie,
    );
    expect(deleted.statusCode).toBe(204);
    expect(String(deleted.headers['set-cookie'])).toMatch(/session_token=;.*(Max-Age=0|Expires=)/i);
    expect((await h.get('/v1/me', ana.cookie)).statusCode).toBe(401);

    const { rows: columns } = await database.pool.query<{
      table_name: string;
      column_name: string;
    }>(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' and data_type in ('text', 'character varying', 'uuid')`,
    );
    const traces: string[] = [];
    for (const { table_name, column_name } of columns) {
      const { rows } = await database.pool.query(
        `select count(*)::int as n from "${table_name}"
         where "${column_name}"::text = $1 or position($2 in lower("${column_name}"::text)) > 0`,
        [ana.id, ana.email],
      );
      if (rows[0].n > 0) traces.push(`${table_name}.${column_name}`);
    }
    expect(traces).toEqual([]);
    const { rows: anaChats } = await database.pool.query(
      `select count(*)::int as n from messages where content like '%Ana''s private chat%'`,
    );
    expect(anaChats[0].n).toBe(0);
    const { rows: benChats } = await database.pool.query(
      `select count(*)::int as n from messages where content like '%Ben''s chat%'`,
    );
    expect(benChats[0].n).toBe(2);
    const { rows: anaProjects } = await database.pool.query(
      `select count(*)::int as n from projects where description like '%Ana''s private chat%'`,
    );
    expect(anaProjects[0].n).toBe(0);
    expect((await h.get('/v1/drafts/welcome', ben.cookie)).json().text).toBe("Ben's idea");
    await h.app.close();
  });
});
