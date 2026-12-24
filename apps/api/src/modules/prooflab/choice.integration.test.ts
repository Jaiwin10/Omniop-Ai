import { readFileSync } from 'node:fs';
import { createDatabase, projects, proofResults, proofRuns } from '@omniop/db';
import { resetTestDatabase } from '@omniop/db/testing';
import { isByokProvider } from '@omniop/providers';
import { applyRun, CATALOG_SOURCES, type Candidate, candidateModels } from '@omniop/registry';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN, createHarness, uniqueEmail } from '../../testing/harness';
import { createProject } from '../projects/store';

const databaseUrl = process.env.DATABASE_URL;
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../../../packages/registry/fixtures/${name}`, import.meta.url),
      'utf8',
    ),
  ) as unknown;
const brief = {
  summary: 'Summarise support tickets.',
  capabilities: [{ id: 'summarization', origin: 'stated' }],
  monthlyUsers: { value: 100, origin: 'stated', quote: '100 people' },
  requestsPerUserPerMonth: { value: 10, origin: 'stated', quote: '10 times' },
  integrations: [],
  constraints: [],
  skippedQuestions: [],
};
const cases = [
  { id: 'a', input: 'Ticket A', expected: { kind: 'contains', all: ['refund'], none: [] } },
  { id: 'b', input: 'Ticket B', expected: { kind: 'contains', all: ['refund'], none: [] } },
];

/** A text model the plan could use for summarising, that ProofLab can run. */
const usable = (c: Candidate) =>
  isByokProvider(c.providerId) &&
  c.inputModalities.includes('text') &&
  c.outputModalities.length === 1 &&
  c.outputModalities[0] === 'text' &&
  (c.contextWindow ?? 0) >= 8000 &&
  !/(embed|guard|rerank|moderation|ft:)/i.test(`${c.displayName} ${c.modelKey}`);

describe.skipIf(!databaseUrl)(
  'ProofLab: use a model in my plan (requires a *_test DATABASE_URL)',
  () => {
    const url = databaseUrl ?? '';
    const database = createDatabase(url, { max: 4 });
    const picked: Candidate[] = [];
    const opened: { app: { close: () => Promise<unknown> } }[] = [];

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
      const all = (await candidateModels(database.db, {}, new Date())).filter(usable);
      // The most expensive usable model, so its option cannot merge with "Cheapest working".
      all.sort((a, b) => Number(b.inputPerM) - Number(a.inputPerM));
      picked.push(...all.slice(0, 2));
      if (picked.length < 2) throw new Error('fixtures need two usable text models');
    });
    afterAll(async () => {
      for (const h of opened) await h.app.close();
      await database.close();
    });

    async function setup(opts: { pending?: boolean; first?: Candidate } = {}) {
      const h = await createHarness(database);
      opened.push(h);
      const email = uniqueEmail('chooser');
      const admin = await h.signInAs(ADMIN);
      await h.send('POST', '/v1/admin/invites', { email }, admin);
      const cookie = await h.signInAs(email);
      const viewer = (await h.get('/test/viewer', cookie)).json();
      const project = await createProject(database.db, viewer.workspaceId, viewer.userId, {
        title: 'Tickets',
        description: 'Summarise support tickets.',
        brief: brief as never,
      });
      await database.db
        .update(projects)
        .set({ status: 'confirmed' })
        .where(eq(projects.id, project.id));
      // A finished run: the first model gets both examples right, the second none.
      const [best, b] = picked as [Candidate, Candidate];
      const a = opts.first ?? best;
      const models = [a, b].map((m) => ({
        providerId: m.providerId,
        modelKey: m.modelKey,
        displayName: m.displayName,
        inputPerM: m.inputPerM,
        outputPerM: m.outputPerM,
      }));
      const [run] = await database.db
        .insert(proofRuns)
        .values({
          workspaceId: viewer.workspaceId,
          projectId: project.id,
          status: 'done',
          instructions: 'Summarise.',
          maxOutputTokens: 256,
          cases,
          models,
          spendLimitUsd: '1',
          worstCaseUsd: '0.01',
          spentUsd: '0.001',
          finishedAt: new Date('2026-12-15T10:00:00.000Z'),
        })
        .returning({ id: proofRuns.id });
      if (!run) throw new Error('run not saved');
      let position = 0;
      for (const c of cases) {
        for (const [i, m] of [a, b].entries()) {
          const pending = opts.pending && i === 0 && c.id === 'b';
          await database.db.insert(proofResults).values({
            runId: run.id,
            workspaceId: viewer.workspaceId,
            position: position++,
            caseId: c.id,
            providerId: m.providerId,
            modelKey: m.modelKey,
            status: 'done',
            output: i === 0 ? 'A refund is due.' : 'No idea.',
            autoPass: pending ? null : i === 0,
            inputTokens: 100,
            outputTokens: 20,
            costUsd: '0.0001',
          });
        }
      }
      const base = `/v1/projects/${project.id}`;
      const choose = (m: Candidate, runId = run.id) =>
        h.send(
          'PUT',
          `${base}/prooflab/choice`,
          { runId, providerId: m.providerId, modelKey: m.modelKey },
          cookie,
        );
      return { h, cookie, base, choose, a, b, runId: run.id };
    }

    it('refuses a model the plan cannot use, instead of saying it is in the plan (KI-124)', async () => {
      const unclear = (await candidateModels(database.db, {}, new Date())).find(
        (c) => isByokProvider(c.providerId) && c.inputModalities.length === 0,
      );
      if (!unclear) throw new Error('fixtures need a model whose abilities are not recorded');
      const { h, cookie, base, choose, a } = await setup({ first: unclear });
      const refused = await choose(a);
      expect(refused.statusCode).toBe(409);
      expect(refused.json().error.code).toBe('does_not_fit');
      const choice = await h.get(`${base}/prooflab/choice`, cookie);
      expect(choice.json().preferredModel).toBeNull();
      // Nothing was designed or saved along the way.
      expect((await h.get(`${base}/blueprint`, cookie)).statusCode).toBe(404);
    });

    it('adds a first option that uses the chosen model, with its evidence, and undoes it', async () => {
      const { h, cookie, base, choose, a } = await setup();
      const chosen = await choose(a);
      expect(chosen.statusCode).toBe(200);
      const { preferredModel, view } = chosen.json();
      expect(preferredModel).toMatchObject({
        providerId: a.providerId,
        modelKey: a.modelKey,
        passed: 2,
        total: 2,
        testedAt: '2026-12-15T10:00:00.000Z',
      });
      const first = view.options[0];
      expect(first.profiles[0]).toBe('tested');
      expect(first.title).toMatch(/^Tested on your examples/);
      expect(first.criterion).toContain('2 of 2 correct on your examples, 15 Dec 2026');
      expect(first.choices.find((c: { kind: string }) => c.kind === 'model').model).toMatchObject({
        providerId: a.providerId,
        modelKey: a.modelKey,
      });
      // The tested option can be approved for the build handoff like any other.
      const handoff = await h.send(
        'POST',
        `${base}/handoffs`,
        { architectureId: first.id },
        cookie,
      );
      expect(handoff.statusCode).toBe(201);
      // The plan the page reads and the saved choice agree.
      const saved = (await h.get(`${base}/blueprint`, cookie)).json();
      expect(saved.options[0].profiles[0]).toBe('tested');
      expect((await h.get(`${base}/prooflab/choice`, cookie)).json().preferredModel.modelKey).toBe(
        a.modelKey,
      );

      const undone = await h.send('DELETE', `${base}/prooflab/choice`, undefined, cookie);
      expect(undone.statusCode).toBe(200);
      expect(undone.json().preferredModel).toBeNull();
      const plain = (await h.get(`${base}/blueprint`, cookie)).json();
      expect(plain.options.some((o: { profiles: string[] }) => o.profiles.includes('tested'))).toBe(
        false,
      );
      expect((await h.get(`${base}/prooflab/choice`, cookie)).json().preferredModel).toBeNull();
    });

    it('refuses a model that got nothing right, one not in the run, and answers waiting for review', async () => {
      const { choose, b } = await setup();
      const none = await choose(b);
      expect(none.statusCode).toBe(409);
      expect(none.json().error.code).toBe('none_passed');
      const untested = await choose({ ...b, modelKey: 'not-in-this-run' });
      expect(untested.json().error.code).toBe('not_tested');

      const waiting = await setup({ pending: true });
      const pending = await waiting.choose(waiting.a);
      expect(pending.statusCode).toBe(409);
      expect(pending.json().error.code).toBe('needs_review');
    });

    it('another workspace cannot see or use the run', async () => {
      const owner = await setup();
      const other = await setup();
      const put = await other.h.send(
        'PUT',
        `${owner.base}/prooflab/choice`,
        { runId: owner.runId, providerId: owner.a.providerId, modelKey: owner.a.modelKey },
        other.cookie,
      );
      expect(put.statusCode).toBe(404);
      expect((await other.h.get(`${owner.base}/prooflab/choice`, other.cookie)).statusCode).toBe(
        404,
      );
      // Nor with its own project and the owner's run.
      const crossRun = await other.choose(owner.a, owner.runId);
      expect(crossRun.statusCode).toBe(404);
    });
  },
);
