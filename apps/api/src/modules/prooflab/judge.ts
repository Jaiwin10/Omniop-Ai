import {
  ACCEPTED_SUGGESTION,
  JUDGE_MIN_MARKED,
  JudgeBody,
  type JudgeView,
  type ProofResult,
} from '@omniop/contracts';
import { type Database, proofRuns } from '@omniop/db';
import {
  buildJudgeRequest,
  JUDGE_MAX_ANSWERS,
  JUDGE_MAX_CHARS,
  JUDGE_MAX_COMPARED,
  parseVerdicts,
} from '@omniop/prooflab';
import { isByokProvider, ProviderError } from '@omniop/providers';
import { costNano, fromNano, inputBound, toNano, worstCaseNano } from '@omniop/spend/money';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../../app';
import { errorBody } from '../../plugins/errors';
import { viewerOf } from '../auth/viewer';
import { getProject } from '../projects/store';
import type { Vault } from '../vault/vault';
import { type ByokFactory, openKey, touchKey } from './keys';
import { viewRun } from './runner';

const RunId = z.object({ id: z.uuid(), runId: z.uuid() });
/** The most one round of suggestions may cost on the person's key. */
const MAX_JUDGE_USD = '0.25';
const TIMEOUT_MS = 90_000;

/**
 * Suggested marks for open-ended answers (KI-52), from a model the person ran, on their own key.
 * They mark a few first; those are judged again without telling the model, so the person sees how
 * often it agrees with them. Nothing is stored here: a suggestion counts only once accepted.
 */
export function registerJudgeRoutes(
  app: App,
  deps: { db: Database; vault: Vault | null; byok: ByokFactory; now: () => Date },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.post(
    '/v1/projects/:id/prooflab/runs/:runId/judge',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: RunId, body: JudgeBody },
      config: { rateLimit: { max: 5, timeWindow: 60_000 } },
    },
    async (request, reply) => {
      const fail = (status: number, code: string, message: string) =>
        reply.code(status).send(errorBody(code, message, request.id));
      const { workspaceId } = viewerOf(request);
      const project = await getProject(deps.db, workspaceId, request.params.id);
      if (!project) return fail(404, 'not_found', 'Not found.');
      const run = await viewRun(deps.db, workspaceId, project.id, request.params.runId);
      if (!run) return fail(404, 'not_found', 'Not found.');
      if (run.finishedAt === null) return fail(409, 'run_in_progress', 'Wait for the run to end.');
      const { providerId, modelKey, criteria } = request.body;
      const model = run.models.find((m) => m.providerId === providerId && m.modelKey === modelKey);
      if (!model || !isByokProvider(providerId)) {
        return fail(409, 'not_in_run', 'Choose a model from this run.');
      }

      const inputs = new Map(
        run.cases.filter((c) => c.expected.kind === 'review').map((c) => [c.id, c.input]),
      );
      const open = run.results.filter(
        (r) => inputs.has(r.caseId) && r.status === 'done' && (r.output ?? '') !== '',
      );
      // Accepted suggestions are not the person's own judgement, so they never prove agreement.
      const own = open.filter((r) => r.humanPass !== null && r.reason !== ACCEPTED_SUGGESTION);
      const unmarked = open.filter((r) => r.humanPass === null);
      if (unmarked.length === 0) return fail(409, 'nothing_to_mark', 'Every answer is marked.');
      if (own.length < JUDGE_MIN_MARKED) {
        return fail(409, 'mark_first', `Mark ${JUDGE_MIN_MARKED} answers yourself first.`);
      }
      const fits = (r: ProofResult) => (r.output ?? '').length <= JUDGE_MAX_CHARS;
      const compare = own.filter(fits).slice(0, JUDGE_MAX_COMPARED);
      const suggest = unmarked.filter(fits).slice(0, JUDGE_MAX_ANSWERS - compare.length);
      if (compare.length < JUDGE_MIN_MARKED || suggest.length === 0) {
        return fail(422, 'too_long', 'These answers are too long for an AI to mark fairly.');
      }
      // Both kinds together in the run's order: nothing shows the model which are already marked.
      const chosen = new Set([...compare, ...suggest].map((r) => r.id));
      const asked = open.filter((r) => chosen.has(r.id));

      if (!deps.vault) return fail(503, 'keys_unavailable', 'Keys are not set up on this server.');
      const key = await openKey(deps.db, deps.vault, workspaceId, providerId);
      if (!key) return fail(409, 'missing_key', 'Add your key for this provider again.');

      const [row] = await deps.db
        .select({ instructions: proofRuns.instructions })
        .from(proofRuns)
        .where(eq(proofRuns.id, run.id));
      const generate = buildJudgeRequest(
        {
          instructions: row?.instructions ?? '',
          criteria,
          answers: asked.map((r) => ({
            input: inputs.get(r.caseId) ?? '',
            output: r.output ?? '',
          })),
        },
        modelKey,
      );
      const worst = worstCaseNano(
        model,
        inputBound(generate.system, generate.turns),
        generate.maxOutputTokens,
      );
      if (worst > toNano(MAX_JUDGE_USD)) {
        return fail(422, 'too_costly', 'This model costs too much to mark answers.');
      }

      const provider = deps.byok(providerId, key);
      let answer: Awaited<ReturnType<typeof provider.generate>>;
      try {
        answer = await provider.generate({ ...generate, signal: AbortSignal.timeout(TIMEOUT_MS) });
      } catch (error) {
        const kind = error instanceof ProviderError ? error.kind : 'unknown';
        // Never the key, the examples or the answers: only what kind of failure it was.
        request.log.warn({ kind }, 'prooflab judging failed');
        return reply.code(502).send({
          ...errorBody('provider_failed', 'The provider returned an error.', request.id),
          kind,
        });
      } finally {
        await touchKey(deps.db, workspaceId, providerId, deps.now());
      }
      const verdicts = parseVerdicts(answer.text, asked.length);
      const suggestions: JudgeView['suggestions'] = [];
      let compared = 0;
      let agreed = 0;
      for (const [i, r] of asked.entries()) {
        const verdict = verdicts.get(i);
        if (!verdict) continue;
        if (r.humanPass === null) {
          suggestions.push({ resultId: r.id, ...verdict });
        } else {
          compared += 1;
          if (verdict.pass === r.humanPass) agreed += 1;
        }
      }
      // Without enough of the person's own marks to compare with, suggestions mean nothing.
      if (compared < JUDGE_MIN_MARKED || suggestions.length === 0) {
        return fail(502, 'judge_unusable', 'The model did not give usable marks.');
      }
      const view: JudgeView = {
        displayName: model.displayName,
        costUsd: fromNano(answer.usage ? costNano(model, answer.usage) : worst),
        compared,
        agreed,
        suggestions,
      };
      return view;
    },
  );
}
