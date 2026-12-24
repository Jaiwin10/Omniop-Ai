import { randomInt } from 'node:crypto';
import {
  COUNTER,
  CounterAnswerRef,
  CounterAsk,
  CounterNoteRef,
  CounterSession,
  CounterStart,
  CounterTeach,
  type ProofCase,
  type ProofModel,
  TaskSet,
} from '@omniop/contracts';
import { counterSessions, type Database, proofResults, proofRuns, proofSets } from '@omniop/db';
import {
  counterSystem,
  jobFromBrief,
  notesIn,
  pickApplicants,
  scoreCounter,
  withNotes,
} from '@omniop/prooflab';
import { isByokProvider, type ModelProvider, ProviderError } from '@omniop/providers';
import { candidateModels } from '@omniop/registry';
import { costNano, fromNano, inputBound, toNano, worstCaseNano } from '@omniop/spend/money';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { usableIn } from '../blueprint/design';
import type { Quotas } from '../plans/quotas';
import { getProject, type ProjectRecord } from '../projects/store';
import type { Vault } from '../vault/vault';
import { type ByokFactory, listKeys, openKey, touchKey } from './keys';
import { labModels } from './models';
import { getTaskSet } from './sets';

const CALL_TIMEOUT_MS = 60_000;
const RETRYABLE = new Set(['rate_limited', 'unavailable', 'timeout']);
/** An answer still missing after this long will not come: its process went away. */
const STALE_MS = 3 * CALL_TIMEOUT_MS;
/** Problems that trying the same model again will not fix, so another one takes the seat. */
const HOPELESS = new Set(['invalid_request', 'unknown', 'empty']);

type Try = {
  id: string;
  status: 'pending' | 'done' | 'failed';
  output: string | null;
  problem: string | null;
  wrong: boolean;
  startedAt: string;
  /** Held back while the call runs, then what it really cost. */
  costUsd: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number | null;
  attempts: number;
};
type Turn = { text: string; answers: Try[][] };
/** Who sits where, and models that could not answer and gave up their seat. */
type Seating = { seats: ProofModel[]; out: string[] };
type Row = typeof counterSessions.$inferSelect;
type Session = Omit<Row, 'models' | 'notes' | 'turns'> & {
  models: Seating;
  notes: string[];
  turns: Turn[];
};
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Job = { tryId: string; model: ProofModel; text: string; system: string; worst: bigint };

class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const load = (row: Row): Session => ({
  ...row,
  models: row.models as Seating,
  notes: row.notes as string[],
  turns: row.turns as Turn[],
});
const allTries = (turns: Turn[]) => turns.flatMap((t) => t.answers.flat());
const modelId = (m: { providerId: string; modelKey: string }) => `${m.providerId}/${m.modelKey}`;
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const scoresOf = (s: Session) =>
  scoreCounter(
    s.turns.map((t) =>
      t.answers.map((tries) => tries.map((x) => ({ ...x, costNano: toNano(x.costUsd) }))),
    ),
    s.models.seats.length,
  );

/** A session for the page. Which model sits where is only included once the person has decided. */
function view(s: Session): CounterSession {
  const scores = s.status === 'finished' && s.runId ? scoresOf(s) : null;
  return CounterSession.parse({
    id: s.id,
    status: s.status,
    seats: s.models.seats.length,
    turns: s.turns.map((t) => ({
      text: t.text,
      answers: t.answers.map((tries) =>
        tries.map(({ status, output, problem, wrong }) => ({ status, output, problem, wrong })),
      ),
    })),
    notes: s.notes,
    spentUsd: s.spentUsd,
    limitUsd: s.spendLimitUsd,
    createdAt: s.createdAt.toISOString(),
    reveal: scores
      ? {
          runId: s.runId,
          total: s.turns.length,
          winner: scores.winner,
          kept: s.kept,
          seats: scores.seats.map((score, i) => {
            const { providerId, modelKey, displayName } = s.models.seats[i] as ProofModel;
            return { providerId, modelKey, displayName, ...score };
          }),
        }
      : null,
  });
}

/**
 * ProofLab's counter (ADR-076). The person asks as a customer; two or three models answer at the
 * same time on the person's own keys; the person marks wrong answers and teaches notes. Every
 * call's worst case is taken from the session's limit before it is made, and replies are never
 * logged. Deciding stores the session as an ordinary finished run, so the plan, the monthly cost
 * and the history work from the same evidence as a detailed test.
 */
export function registerCounterRoutes(
  app: App,
  deps: {
    db: Database;
    vault: Vault | null;
    byok: ByokFactory;
    now: () => Date;
    quotas: Quotas;
    retryDelayMs?: number;
  },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;
  const { db } = deps;
  const closing = new AbortController();
  app.addHook('preClose', async () => closing.abort());

  const Id = z.object({ id: z.uuid() });
  const guards = { preHandler: [requireSameOrigin, requireViewer] };
  const limited = (max: number) => ({ config: { rateLimit: { max, timeWindow: 60_000 } } });

  const latest = async (tx: Database | Tx, workspaceId: string, projectId: string) => {
    const [row] = await tx
      .select()
      .from(counterSessions)
      .where(
        and(eq(counterSessions.workspaceId, workspaceId), eq(counterSessions.projectId, projectId)),
      )
      .orderBy(desc(counterSessions.createdAt))
      .limit(1);
    return row ? load(row) : null;
  };

  /** Marks answers that will never come as failed. What was held back for them stays counted. */
  function expire(s: Session): boolean {
    const before = deps.now().getTime() - STALE_MS;
    let changed = false;
    for (const t of allTries(s.turns)) {
      if (t.status === 'pending' && Date.parse(t.startedAt) < before) {
        t.status = 'failed';
        t.problem = 'interrupted';
        changed = true;
      }
    }
    return changed;
  }

  /** Changes a session with its row locked, so answers arriving together never overwrite. */
  function change<T>(id: string, edit: (s: Session, tx: Tx) => Promise<T> | T) {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(counterSessions)
        .where(eq(counterSessions.id, id))
        .for('update');
      if (!row) throw new Refusal(404, 'not_found', 'Not found.');
      const session = load(row);
      expire(session);
      const result = await edit(session, tx);
      await tx
        .update(counterSessions)
        .set({
          status: session.status,
          models: session.models,
          notes: session.notes,
          turns: session.turns,
          spendLimitUsd: session.spendLimitUsd,
          spentUsd: session.spentUsd,
          runId: session.runId,
          kept: session.kept,
          updatedAt: deps.now(),
        })
        .where(eq(counterSessions.id, id));
      return { session, result };
    });
  }

  /** The person's project and its open session, or the refusal that explains what is missing. */
  async function mine(request: FastifyRequest, projectId: string) {
    const viewer = viewerOf(request);
    const project = await getProject(db, viewer.workspaceId, projectId);
    if (!project) throw new Refusal(404, 'not_found', 'Not found.');
    return { viewer, project, session: await latest(db, viewer.workspaceId, project.id) };
  }
  async function openSession(request: FastifyRequest, projectId: string) {
    const found = await mine(request, projectId);
    if (found.session?.status !== 'open') {
      throw new Refusal(409, 'no_session', 'Start a new round first.');
    }
    return { ...found, session: found.session };
  }
  const stillOpen = (s: Session) => {
    if (s.status !== 'open') throw new Refusal(409, 'no_session', 'Start a new round first.');
    if (allTries(s.turns).some((t) => t.status === 'pending')) {
      throw new Refusal(409, 'busy', 'They are still answering. Give them a moment.');
    }
  };

  /**
   * Models this workspace could seat: chat models with a price, from providers it has keys for.
   * Only ones the plan could use, so whoever wins can really be hired; when hardly any are, all
   * of them, and hiring explains itself.
   */
  async function pool(workspaceId: string, project: ProjectRecord) {
    const keys = new Set((await listKeys(db, workspaceId)).map((k) => k.providerId));
    const now = deps.now();
    const all = labModels(await candidateModels(db, {}, now)).filter(
      (m) => isByokProvider(m.providerId) && keys.has(m.providerId),
    );
    const usable = usableIn(project, all, now);
    return usable.length >= 2 ? usable : all;
  }
  const priced = (m: Awaited<ReturnType<typeof pool>>[number]): ProofModel => ({
    providerId: m.providerId,
    modelKey: m.modelKey,
    displayName: m.displayName,
    inputPerM: m.inputPerM,
    outputPerM: m.outputPerM,
    ...(m.cachedInputPerM ? { cachedInputPerM: m.cachedInputPerM } : {}),
  });

  /** Adds a waiting answer for each seat, holding back the most the calls could cost. */
  function hold(s: Session, turn: Turn, seats: number[]): Job[] {
    const system = counterSystem(s.instructions, s.notes);
    const jobs = seats.map((seat) => {
      const model = s.models.seats[seat];
      if (!model) throw new Refusal(422, 'no_seat', 'Nobody sits there.');
      const tokens = inputBound(system, [{ role: 'user', text: turn.text }]);
      return { seat, model, worst: worstCaseNano(model, tokens, COUNTER.maxOutputTokens) };
    });
    const total = jobs.reduce((sum, j) => sum + j.worst, toNano(s.spentUsd));
    if (total > toNano(s.spendLimitUsd)) {
      throw new Refusal(
        409,
        'over_limit',
        'The next answers could pass your spend limit, so nothing was sent.',
      );
    }
    s.spentUsd = fromNano(total);
    return jobs.map(({ seat, model, worst }) => {
      const tryId = crypto.randomUUID();
      const waiting: Try = {
        id: tryId,
        status: 'pending',
        output: null,
        problem: null,
        wrong: false,
        startedAt: deps.now().toISOString(),
        costUsd: fromNano(worst),
        inputTokens: 0,
        outputTokens: 0,
        latencyMs: null,
        attempts: 0,
      };
      const tries = turn.answers[seat];
      if (tries) tries.push(waiting);
      else turn.answers[seat] = [waiting];
      return { tryId, model, text: turn.text, system, worst };
    });
  }

  /** One model's answer. Never throws: a failure becomes a kind the page can explain. */
  async function answer(provider: ModelProvider | null, job: Job): Promise<Partial<Try>> {
    if (!provider) return { status: 'failed', problem: 'missing_key', costUsd: fromNano(0n) };
    for (let attempts = 1; ; attempts++) {
      const started = performance.now();
      const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
      try {
        const reply = await provider.generate({
          model: job.model.modelKey,
          system: job.system,
          turns: [{ role: 'user', text: job.text }],
          maxOutputTokens: COUNTER.maxOutputTokens,
          signal: AbortSignal.any([timeout, closing.signal]),
        });
        const text = reply.text.trim();
        const problem =
          reply.finish === 'refused'
            ? 'declined'
            : text !== ''
              ? null
              : reply.finish === 'length'
                ? 'cut_off'
                : 'empty';
        return {
          status: problem ? 'failed' : 'done',
          output: text || null,
          problem,
          costUsd: fromNano(reply.usage ? costNano(job.model, reply.usage) : job.worst),
          inputTokens: reply.usage?.inputTokens ?? 0,
          outputTokens: reply.usage?.outputTokens ?? 0,
          latencyMs: Math.round(performance.now() - started),
          attempts,
        };
      } catch (error) {
        const failure = error instanceof ProviderError ? error : new ProviderError('unknown');
        const kind = closing.signal.aborted
          ? 'interrupted'
          : timeout.aborted
            ? 'timeout'
            : failure.kind;
        if (RETRYABLE.has(kind) && attempts < 2) {
          await new Promise((resolve) => setTimeout(resolve, deps.retryDelayMs ?? 1000));
          continue;
        }
        return {
          status: 'failed',
          problem: kind,
          costUsd: fromNano(failure.usage ? costNano(job.model, failure.usage) : 0n),
          attempts,
        };
      }
    }
  }

  /** Runs the calls at the same time, storing each answer as it arrives, and waits for all. */
  async function run(request: FastifyRequest, s: Session, jobs: Job[]) {
    const providers = new Map<string, ModelProvider | null>();
    for (const { providerId } of new Set(jobs.map((j) => j.model))) {
      if (providers.has(providerId) || !isByokProvider(providerId)) continue;
      const key = deps.vault ? await openKey(db, deps.vault, s.workspaceId, providerId) : null;
      providers.set(providerId, key ? deps.byok(providerId, key) : null);
    }
    await Promise.all(
      jobs.map(async (job) => {
        const result = await answer(providers.get(job.model.providerId) ?? null, job);
        // Never the question or the reply: only what kind of failure it was.
        if (result.problem) request.log.warn({ kind: result.problem }, 'counter answer failed');
        await change(s.id, (now) => {
          const waiting = allTries(now.turns).find((t) => t.id === job.tryId);
          if (waiting?.status !== 'pending') return;
          Object.assign(waiting, result);
          now.spentUsd = fromNano(toNano(now.spentUsd) - job.worst + toNano(waiting.costUsd));
        }).catch((error: unknown) => {
          // The person started over while this model was answering: nothing left to store.
          if (!(error instanceof Refusal)) throw error;
        });
      }),
    );
    for (const providerId of providers.keys()) {
      await touchKey(db, s.workspaceId, providerId, deps.now());
    }
    const [row] = await db.select().from(counterSessions).where(eq(counterSessions.id, s.id));
    if (!row) throw new Refusal(409, 'no_session', 'Start a new round first.');
    return view(load(row));
  }

  const answering =
    <P extends FastifyRequest>(handler: (request: P) => Promise<unknown>) =>
    async (request: P, reply: FastifyReply) => {
      try {
        return await handler(request);
      } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        return reply.code(error.status).send(errorBody(error.code, error.message, request.id));
      }
    };

  const base = '/v1/projects/:id/prooflab/counter';

  app.get(base, { preHandler: requireViewer, schema: { params: Id } }, async (request, reply) => {
    const { workspaceId } = viewerOf(request);
    const project = await getProject(db, workspaceId, request.params.id);
    if (!project) return reply.code(404).send(errorBody('not_found', 'Not found.', request.id));
    const session = await latest(db, workspaceId, project.id);
    if (session) expire(session);
    const keys = await listKeys(db, workspaceId);
    return { session: session ? view(session) : null, keys: keys.map((k) => k.providerId) };
  });

  // Opens a round: who applies, and in which seat, is decided here and kept from the page.
  app.post(
    base,
    { ...guards, ...limited(20), schema: { params: Id, body: CounterStart } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const { viewer, project, session } = await mine(request, request.params.id);
        const { prefer, restart } = request.body;
        if (session?.status === 'open') {
          if (!restart) return view(session);
          await db.delete(counterSessions).where(eq(counterSessions.id, session.id));
        }
        const quota = await deps.quotas.check('proofRunsPerDay', viewer.workspaceId);
        if (quota) throw new Refusal(409, 'quota_reached', quota.message);
        const models = await pool(viewer.workspaceId, project);
        const seats = pickApplicants(models, prefer, COUNTER.seats).map(priced);
        if (seats.length < 2) {
          throw new Refusal(
            409,
            models.length === 0 ? 'missing_key' : 'too_few_models',
            models.length === 0
              ? 'Add your key for one AI provider first.'
              : 'Your keys reach fewer than two priced models. Add a key for another provider.',
          );
        }
        const saved = await getTaskSet(db, viewer.workspaceId, project.id);
        const told = saved?.instructions.trim() ?? '';
        const [row] = await db
          .insert(counterSessions)
          .values({
            workspaceId: viewer.workspaceId,
            projectId: project.id,
            models: { seats: shuffled(seats), out: [] } satisfies Seating,
            // Instructions the person saved come first; without any, the job is their own brief.
            instructions: told ? withNotes(told, []) : jobFromBrief(project.brief).slice(0, 1900),
            notes: notesIn(told),
            turns: [],
            spendLimitUsd: COUNTER.limitUsd,
            createdBy: viewer.userId,
            createdAt: deps.now(),
          })
          .onConflictDoNothing()
          .returning();
        // Another tab opened a round at the same moment: both use that one.
        const opened = row ? load(row) : await latest(db, viewer.workspaceId, project.id);
        if (!opened) throw new Refusal(409, 'no_session', 'Start a new round first.');
        return view(opened);
      })(request, reply),
  );

  app.post(
    `${base}/ask`,
    { ...guards, ...limited(20), schema: { params: Id, body: CounterAsk } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const { session, result } = await change(open.session.id, (s) => {
          stillOpen(s);
          if (s.turns.length >= COUNTER.turns) {
            throw new Refusal(409, 'enough', 'That is plenty of questions. Time to decide.');
          }
          const turn: Turn = { text: request.body.text, answers: [] };
          const jobs = hold(s, turn, [...s.models.seats.keys()]);
          s.turns.push(turn);
          return jobs;
        });
        return run(request, session, result);
      })(request, reply),
  );

  // "That's wrong": with a note, the seats named read it and try again; without, only the mark.
  app.post(
    `${base}/teach`,
    { ...guards, ...limited(30), schema: { params: Id, body: CounterTeach } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const { session, result } = await change(open.session.id, (s) => {
          stillOpen(s);
          const turn = s.turns[request.body.turn];
          const seats = [...new Set(request.body.seats)];
          if (!turn) throw new Refusal(422, 'no_turn', 'That question is not in this round.');
          const last = seats.map((seat) => turn.answers[seat]?.at(-1));
          if (last.some((t) => t?.status !== 'done')) {
            throw new Refusal(409, 'no_answer', 'There is no answer there to correct.');
          }
          for (const t of last) if (t) t.wrong = true;
          const note = request.body.note ? oneLine(request.body.note) : null;
          if (!note) return [];
          if (seats.some((seat) => (turn.answers[seat]?.length ?? 0) >= COUNTER.tries)) {
            throw new Refusal(409, 'too_many_tries', 'They have had enough tries at this one.');
          }
          if (!s.notes.includes(note)) {
            if (s.notes.length >= COUNTER.notes) {
              throw new Refusal(409, 'wall_full', 'The wall is full. Take a note down first.');
            }
            s.notes.push(note);
          }
          return hold(s, turn, seats);
        });
        return result.length > 0 ? run(request, session, result) : view(session);
      })(request, reply),
  );

  // "Actually, it was fine."
  app.post(
    `${base}/fine`,
    { ...guards, ...limited(60), schema: { params: Id, body: CounterAnswerRef } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const { session } = await change(open.session.id, (s) => {
          stillOpen(s);
          const last = s.turns[request.body.turn]?.answers[request.body.seat]?.at(-1);
          if (!last) throw new Refusal(422, 'no_answer', 'There is no answer there.');
          last.wrong = false;
        });
        return view(session);
      })(request, reply),
  );

  // An answer that never came: try again, or seat another model when this one can't answer at all.
  app.post(
    `${base}/retry`,
    { ...guards, ...limited(20), schema: { params: Id, body: CounterAnswerRef } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const models = await pool(open.viewer.workspaceId, open.project);
        const { session, result } = await change(open.session.id, (s) => {
          stillOpen(s);
          const { seat, turn: at } = request.body;
          const turn = s.turns[at];
          const last = turn?.answers[seat]?.at(-1);
          if (!turn || last?.status !== 'failed') {
            throw new Refusal(409, 'nothing_to_retry', 'That answer is already here.');
          }
          const model = s.models.seats[seat];
          const answered = s.turns.some((t) => t.answers[seat]?.some((x) => x.status === 'done'));
          if (model && !answered && HOPELESS.has(last.problem ?? '')) {
            const taken = new Set([...s.models.seats.map(modelId), ...s.models.out]);
            const [next] = pickApplicants(
              models.filter((m) => !taken.has(modelId(m))),
              [],
              1,
            );
            if (!next) {
              throw new Refusal(409, 'nobody_left', 'No other model on your keys can step in.');
            }
            s.models.out.push(modelId(model));
            s.models.seats[seat] = priced(next);
            // The newcomer has not been asked anything yet, so it answers every question so far.
            for (const t of s.turns) t.answers[seat] = [];
            return s.turns.flatMap((t) => hold(s, t, [seat]));
          }
          if ((turn.answers[seat]?.length ?? 0) >= COUNTER.tries) {
            throw new Refusal(409, 'too_many_tries', 'They have had enough tries at this one.');
          }
          return hold(s, turn, [seat]);
        });
        return run(request, session, result);
      })(request, reply),
  );

  app.delete(
    `${base}/notes/:index`,
    {
      ...guards,
      ...limited(60),
      schema: { params: Id.extend({ index: z.coerce.number().pipe(CounterNoteRef.shape.index) }) },
    },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const { session } = await change(open.session.id, (s) => {
          stillOpen(s);
          s.notes.splice(request.params.index, 1);
        });
        return view(session);
      })(request, reply),
  );

  // One more dollar, only when the person asks for it, up to a fixed most.
  app.post(
    `${base}/limit`,
    { ...guards, ...limited(10), schema: { params: Id } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const { session } = await change(open.session.id, (s) => {
          const next = toNano(s.spendLimitUsd) + toNano(COUNTER.limitUsd);
          if (next > toNano(COUNTER.maxLimitUsd)) {
            throw new Refusal(409, 'limit_max', 'This round has reached its highest spend limit.');
          }
          s.spendLimitUsd = fromNano(next);
        });
        return view(session);
      })(request, reply),
  );

  // "Who gets the job?": closes the round, shows who was who, and keeps it as a finished run.
  app.post(
    `${base}/finish`,
    { ...guards, ...limited(10), schema: { params: Id } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const open = await openSession(request, request.params.id);
        const { session } = await change(open.session.id, async (s, tx) => {
          stillOpen(s);
          if (s.turns.length < COUNTER.minTurns) {
            throw new Refusal(409, 'too_few', `Ask at least ${COUNTER.minTurns} questions first.`);
          }
          const seats = s.models.seats;
          const [run] = await tx
            .insert(proofRuns)
            .values({
              workspaceId: s.workspaceId,
              projectId: s.projectId,
              status: 'done',
              instructions: withNotes(s.instructions, s.notes),
              maxOutputTokens: COUNTER.maxOutputTokens,
              cases: casesOf(s),
              models: seats,
              spendLimitUsd: s.spendLimitUsd,
              worstCaseUsd: s.spendLimitUsd,
              spentUsd: s.spentUsd,
              createdBy: open.viewer.userId,
              createdAt: deps.now(),
              finishedAt: deps.now(),
            })
            .returning({ id: proofRuns.id });
          if (!run) throw new Error('run not created');
          await tx.insert(proofResults).values(
            s.turns.flatMap((t, i) =>
              seats.map((m, seat) => {
                const last = t.answers[seat]?.at(-1);
                const done = last?.status === 'done';
                return {
                  runId: run.id,
                  workspaceId: s.workspaceId,
                  position: i * seats.length + seat,
                  caseId: caseId(s, i),
                  providerId: m.providerId,
                  modelKey: m.modelKey,
                  status: done ? 'done' : 'failed',
                  output: last?.output ?? null,
                  humanPass: done ? !last.wrong : null,
                  reason: done ? 'Judged by you at the counter' : 'No answer',
                  latencyMs: last?.latencyMs ?? null,
                  inputTokens: last?.inputTokens ?? 0,
                  outputTokens: last?.outputTokens ?? 0,
                  costUsd: last?.costUsd ?? '0',
                  attempts: last?.attempts ?? 0,
                  errorKind: done ? null : (last?.problem ?? 'unknown'),
                };
              }),
            ),
          );
          s.status = 'finished';
          s.runId = run.id;
        });
        return view(session);
      })(request, reply),
  );

  // Hiring keeps what was taught: the notes join the project's instructions, and the questions
  // its examples, so a later detailed test starts from them. Nothing already saved is dropped.
  app.post(
    `${base}/keep`,
    { ...guards, ...limited(10), schema: { params: Id } },
    (request, reply) =>
      answering<typeof request>(async () => {
        const found = await mine(request, request.params.id);
        if (found.session?.status !== 'finished') {
          throw new Refusal(409, 'not_finished', 'Decide who gets the job first.');
        }
        const { session } = await change(found.session.id, async (s, tx) => {
          if (s.kept) return;
          await tx.execute(sql`select 1 from projects where id = ${s.projectId} for update`);
          const [row] = await tx
            .select({ taskSet: proofSets.taskSet })
            .from(proofSets)
            .where(eq(proofSets.projectId, s.projectId));
          const saved = row ? TaskSet.parse(row.taskSet) : null;
          const told = saved?.instructions.trim() ?? '';
          const notes = [...new Set([...notesIn(told), ...s.notes])];
          const asked = new Set(saved?.cases.map((c) => c.input));
          const cases = [
            ...(saved?.cases ?? []),
            ...casesOf(s).filter((c) => !asked.has(c.input)),
          ].slice(0, 20);
          const next = TaskSet.safeParse({
            instructions: withNotes(told || s.instructions, notes),
            maxOutputTokens: saved?.maxOutputTokens ?? COUNTER.maxOutputTokens,
            cases,
          });
          if (!next.success) {
            throw new Refusal(
              422,
              'too_long',
              'Your saved instructions have no room for these notes. Shorten them first.',
            );
          }
          const values = { taskSet: next.data, updatedBy: found.viewer.userId };
          await tx
            .insert(proofSets)
            .values({ projectId: s.projectId, workspaceId: s.workspaceId, ...values })
            .onConflictDoUpdate({
              target: proofSets.projectId,
              set: { ...values, updatedAt: deps.now() },
            });
          s.kept = true;
        });
        return view(session);
      })(request, reply),
  );
}

const caseId = (s: Session, i: number) => `counter-${s.id.slice(0, 8)}-${i + 1}`;
const casesOf = (s: Session): ProofCase[] =>
  s.turns.map((t, i) => ({ id: caseId(s, i), input: t.text, expected: { kind: 'review' } }));
