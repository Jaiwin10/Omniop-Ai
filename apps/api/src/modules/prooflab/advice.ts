import { AdviceBody, type AdviceView } from '@omniop/contracts';
import { type Database, proofRuns } from '@omniop/db';
import {
  ADVICE_MAX_FAILURES,
  buildAdviceRequest,
  type Failure,
  parseAdvice,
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
/** The most one suggestion may cost on the person's key; far above a normal call. */
const MAX_ADVICE_USD = '0.25';
const TIMEOUT_MS = 60_000;

/**
 * After a run, one model the person ran suggests a clearer instruction from the answers that went
 * wrong. It runs on the person's own key, so their examples go only to a model they chose to run
 * (ADR-067). Nothing is saved: the person reads, edits and saves the suggestion themselves.
 */
export function registerAdviceRoutes(
  app: App,
  deps: { db: Database; vault: Vault | null; byok: ByokFactory; now: () => Date },
): void {
  const { requireViewer, requireSameOrigin } = app.guards;

  app.post(
    '/v1/projects/:id/prooflab/runs/:runId/advice',
    {
      preHandler: [requireSameOrigin, requireViewer],
      schema: { params: RunId, body: AdviceBody },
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
      const { providerId, modelKey } = request.body;
      const model = run.models.find((m) => m.providerId === providerId && m.modelKey === modelKey);
      if (!model || !isByokProvider(providerId)) {
        return fail(409, 'not_in_run', 'Choose a model from this run.');
      }

      // One wrong answer per example, in the run's order.
      const failures: Failure[] = [];
      for (const c of run.cases) {
        const wrong = run.results.find(
          (r) =>
            r.caseId === c.id &&
            r.status === 'done' &&
            r.output !== null &&
            (r.humanPass ?? r.autoPass) === false,
        );
        if (wrong?.output != null) {
          failures.push({
            input: c.input,
            expected: c.expected,
            output: wrong.output,
            reason: wrong.humanPass === false ? 'A person marked it wrong' : wrong.reason,
          });
        }
      }
      if (failures.length === 0) return fail(409, 'nothing_wrong', 'No answer was wrong.');

      if (!deps.vault) return fail(503, 'keys_unavailable', 'Keys are not set up on this server.');
      const key = await openKey(deps.db, deps.vault, workspaceId, providerId);
      if (!key) return fail(409, 'missing_key', 'Add your key for this provider again.');

      const generate = buildAdviceRequest(
        { instructions: (await instructionsOf(run.id)) ?? '', failures },
        modelKey,
      );
      const worst = worstCaseNano(
        model,
        inputBound(generate.system, generate.turns),
        generate.maxOutputTokens,
      );
      if (worst > toNano(MAX_ADVICE_USD)) {
        return fail(422, 'too_costly', 'This model costs too much for a suggestion.');
      }

      const provider = deps.byok(providerId, key);
      let answer: Awaited<ReturnType<typeof provider.generate>>;
      try {
        answer = await provider.generate({ ...generate, signal: AbortSignal.timeout(TIMEOUT_MS) });
      } catch (error) {
        const kind = error instanceof ProviderError ? error.kind : 'unknown';
        // Never the key, the examples or the answers: only what kind of failure it was.
        request.log.warn({ kind }, 'prooflab advice failed');
        return reply.code(502).send({
          ...errorBody('provider_failed', 'The provider returned an error.', request.id),
          kind,
        });
      } finally {
        await touchKey(deps.db, workspaceId, providerId, deps.now());
      }
      const advice = parseAdvice(answer.text);
      if (!advice)
        return fail(502, 'advice_unusable', 'The model did not give a usable suggestion.');
      const cost = answer.usage ? costNano(model, answer.usage) : worst;
      const view: AdviceView = {
        ...advice,
        displayName: model.displayName,
        costUsd: fromNano(cost),
        shown: Math.min(failures.length, ADVICE_MAX_FAILURES),
      };
      return view;
    },
  );

  /** The instruction the run used: kept with the run, not with the (possibly edited) saved set. */
  async function instructionsOf(runId: string): Promise<string | null> {
    const [row] = await deps.db
      .select({ instructions: proofRuns.instructions })
      .from(proofRuns)
      .where(eq(proofRuns.id, runId));
    return row?.instructions ?? null;
  }
}
