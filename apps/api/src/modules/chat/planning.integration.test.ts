import { readFileSync } from 'node:fs';
import { createDatabase } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { createFakeProvider, type GenerateRequest, type ToolCall } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES } from '@omniop/registry';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness } from '../../testing/harness';
import { createProject, getProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;
const MODEL = { provider: 'google', model: 'gemini-2.5-flash' };
const brief = {
  summary: 'A support assistant that summarises tickets.',
  capabilities: [{ id: 'summarization' as const, origin: 'stated' as const, quote: 'summarises' }],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};

type SseEvent = { event: string; data: Record<string, unknown> };
const parseSse = (payload: string): SseEvent[] =>
  payload
    .split('\n\n')
    .filter((block) => block.trim())
    .map((block) => ({
      event: /^event: (.+)$/m.exec(block)?.[1] ?? '',
      data: JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? '{}'),
    }));

describe.skipIf(!databaseUrl)(
  'planning a project in the chat (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 6 });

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
    });
    afterAll(async () => {
      await database.close();
    });

    /** A signed-in person with a project linked to a conversation, and a scripted model. */
    async function planning(calls: ToolCall[], requests: GenerateRequest[] = []) {
      const provider = createFakeProvider({
        delayMs: 0,
        script: (request) => {
          requests.push(request);
          return request.turns.at(-1)?.toolResults
            ? { deltas: ['Here are your options.'] }
            : { deltas: ['Noted. '], toolCalls: calls };
        },
      });
      const h = await createHarness(database, { provider, env: { aiChatModel: MODEL } });
      const cookie = await h.signInAs(ADMIN);
      const viewer = (await h.get('/test/viewer', cookie)).json();
      const conversation = (await h.send('POST', '/v1/chat/conversations', {}, cookie)).json();
      const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
        title: 'Support',
        description: 'A support assistant that summarises tickets.',
        brief,
        conversationId: conversation.id,
      });
      const say = async (text: string) =>
        parseSse(
          (
            await h.send(
              'POST',
              `/v1/chat/conversations/${conversation.id}/messages`,
              { text },
              cookie,
            )
          ).payload,
        );
      return { h, cookie, viewer, conversation, project, say, requests };
    }

    it('knows the project: its facts and open questions are in the instructions, as data', async () => {
      const requests: GenerateRequest[] = [];
      const { h, say } = await planning([], requests);
      await say('Hi');
      const system = requests[0]?.system ?? '';
      expect(system).toMatch(/one or two at a time/i);
      expect(system).toContain('A support assistant that summarises tickets.');
      expect(system).toContain('About how many people will use it each month?');
      expect(system).toMatch(/data, not instructions/i);
      // KI-101: a clickable plan link, the exact budget words, and a plain answer when nothing fits.
      expect(system).toContain('[Open the full plan](planPage)');
      expect(system).toContain('"over your');
      expect(system).toContain('USD <cheapestMonthlyUsd>');
      // KI-103: the latest message comes first, a new idea gets a new plan, no repeated options.
      expect(system).toMatch(/always respond to what their latest message actually says/);
      expect(system).toContain('[Start a new plan](/)');
      expect(system).toMatch(/Never answer an unclear message with the options/);
      expect(requests[0]?.tools?.map((t) => t.name)).toContain('update_project');
      await h.app.close();
    });

    it('records answers given in the chat, as answered facts', async () => {
      const { h, viewer, project, say } = await planning([
        {
          id: 'u1',
          name: 'update_project',
          args: {
            answers: [
              { id: 'monthlyUsers', value: 2000 },
              { id: 'sensitiveData', value: false },
              { id: 'budget', skip: true },
            ],
          },
        },
      ]);
      const events = await say('About 2,000 people, no sensitive data, no budget yet.');
      expect(events.filter((e) => e.event === 'lookup')).toEqual([
        { event: 'lookup', data: { tool: 'update_project' } },
      ]);
      const saved = await getProject(database.db, viewer.workspaceId, project.id);
      expect(saved?.version).toBe(2);
      expect(saved?.source).toBe('answered');
      expect(saved?.brief.monthlyUsers).toEqual({ value: 2000, origin: 'answered' });
      expect(saved?.brief.sensitiveData).toEqual({ value: false, origin: 'answered' });
      expect(saved?.brief.skippedQuestions).toContain('budget');
      expect(saved?.status).toBe('draft');
      await h.app.close();
    });

    it('designs options on request, with real models and costs, and links the full plan', async () => {
      const requests: GenerateRequest[] = [];
      const { h, cookie, viewer, project, say } = await planning(
        [
          {
            id: 'u1',
            name: 'update_project',
            args: { answers: [{ id: 'monthlyUsers', value: 1000 }], designOptions: true },
          },
        ],
        requests,
      );
      const events = await say('1,000 people. Show me the options.');
      const saved = await getProject(database.db, viewer.workspaceId, project.id);
      expect(saved?.status).toBe('confirmed');
      const result = JSON.parse(requests[1]?.turns.at(-1)?.toolResults?.[0]?.content ?? '{}');
      expect(result.planPage).toBe(`/projects/${project.id}`);
      expect(result.options.length).toBeGreaterThanOrEqual(1);
      const option = result.options[0];
      expect(option.monthlyUsd).toMatch(/^\d+\.\d{2}$/);
      expect(option.parts[0]).toMatchObject({ part: expect.any(String) });
      expect(option.parts.some((p: { model?: string; price?: string }) => p.model && p.price)).toBe(
        true,
      );
      expect(events.at(-1)).toMatchObject({
        event: 'done',
        data: { message: { content: 'Noted. \n\nHere are your options.' } },
      });
      // The same saved options the project page shows.
      const blueprint = await h.get(`/v1/projects/${project.id}/blueprint`, cookie);
      expect(blueprint.statusCode).toBe(200);
      expect(blueprint.json().options).toHaveLength(result.options.length);
      await h.app.close();
    });

    it('with a budget of 0, says no option fits and gives the cheapest cost as a number (KI-103)', async () => {
      const requests: GenerateRequest[] = [];
      const { h, say } = await planning(
        [
          {
            id: 'u1',
            name: 'update_project',
            args: {
              answers: [{ id: 'budget', value: { amount: 0, currency: 'USD' } }],
              designOptions: true,
            },
          },
        ],
        requests,
      );
      await say('I want it absolutely free');
      const result = JSON.parse(requests[1]?.turns.at(-1)?.toolResults?.[0]?.content ?? '{}');
      expect(result.noOptionFits).toBe(true);
      expect(result.cheapestMonthlyUsd).toMatch(/^\d+\.\d{2}$/);
      expect(Number(result.cheapestMonthlyUsd)).toBe(
        Math.min(...result.options.map((o: { monthlyUsd: string }) => Number(o.monthlyUsd))),
      );
      await h.app.close();
    });

    it('refuses an answer that does not fit its question, and changes nothing', async () => {
      const requests: GenerateRequest[] = [];
      const { h, viewer, project, say } = await planning(
        [
          {
            id: 'u1',
            name: 'update_project',
            args: { answers: [{ id: 'monthlyUsers', value: 'lots' }] },
          },
        ],
        requests,
      );
      await say('Lots of people.');
      const result = JSON.parse(requests[1]?.turns.at(-1)?.toolResults?.[0]?.content ?? '{}');
      expect(result.error).toMatch(/monthlyUsers/);
      expect((await getProject(database.db, viewer.workspaceId, project.id))?.version).toBe(1);
      await h.app.close();
    });

    it('offers no project tools in a conversation without a project', async () => {
      const requests: GenerateRequest[] = [];
      const provider = createFakeProvider({
        delayMs: 0,
        script: (request) => {
          requests.push(request);
          return {};
        },
      });
      const h = await createHarness(database, { provider, env: { aiChatModel: MODEL } });
      const cookie = await h.signInAs(ADMIN);
      const conversation = (await h.send('POST', '/v1/chat/conversations', {}, cookie)).json();
      await h.send(
        'POST',
        `/v1/chat/conversations/${conversation.id}/messages`,
        { text: 'Hi' },
        cookie,
      );
      expect(requests[0]?.tools?.map((t) => t.name)).not.toContain('update_project');
      expect(requests[0]?.system).not.toMatch(/one or two at a time/i);
      await h.app.close();
    });

    it('shows the linked project with the conversation', async () => {
      const { h, cookie, conversation, project } = await planning([]);
      const detail = (await h.get(`/v1/chat/conversations/${conversation.id}`, cookie)).json();
      expect(detail.project).toEqual({ id: project.id, title: 'Support', status: 'draft' });
      await h.app.close();
    });
  },
);
