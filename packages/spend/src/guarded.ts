import {
  collectStream,
  type Finish,
  type GenerateRequest,
  type ModelProvider,
  ProviderError,
  type Usage,
} from '@omniop/providers';
import type { RefusalReason, SpendGuard, Workflow } from './guard';
import { inputBound } from './money';

/** The spend guard said no before any call was made. */
export class GuardRefusal extends Error {
  constructor(readonly reason: RefusalReason) {
    super(`AI call refused: ${reason}`);
    this.name = 'GuardRefusal';
  }
}

const BUSY = new Set(['rate_limited', 'unavailable', 'timeout']);
/**
 * Waits before trying a busy call again (KI-100). Google's free plan often answers "unavailable"
 * for a moment; giving up at once failed whole project plans. After these, the error stands.
 */
export const BUSY_RETRY_DELAYS_MS = process.env.VITEST ? [0, 0, 0] : [2_000, 5_000, 15_000];

async function collectWithRetry(
  provider: Pick<ModelProvider, 'stream'>,
  request: GenerateRequest,
): ReturnType<typeof collectStream> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await collectStream(provider, request);
    } catch (error) {
      const delay = BUSY_RETRY_DELAYS_MS[attempt];
      const busy = error instanceof ProviderError && BUSY.has(error.kind);
      if (!busy || delay === undefined || request.signal?.aborted) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

/**
 * A `generate` whose every call reserves its worst case first and records the real cost after;
 * a provider failure is recorded as failed and rethrown as the original ProviderError. The app's
 * calls and Omniop's own evaluation runs both go through here.
 */
export function guardedGenerate(deps: {
  guard: SpendGuard;
  provider: Pick<ModelProvider, 'stream'>;
  model: { provider: string; model: string };
  userId: string | null;
  workspaceId: string | null;
  workflow: Workflow;
}) {
  return async (
    request: GenerateRequest,
  ): Promise<{ text: string; finish: Finish; usage: Usage | null; costUsd: string }> => {
    const reservation = await deps.guard.reserve({
      userId: deps.userId,
      workspaceId: deps.workspaceId,
      workflow: deps.workflow,
      provider: deps.model.provider,
      model: deps.model.model,
      inputBound: inputBound(request.system, request.turns),
      maxOutputTokens: request.maxOutputTokens,
    });
    if (!reservation.ok) throw new GuardRefusal(reservation.reason);
    try {
      const reply = await collectWithRetry(deps.provider, { ...request, model: deps.model.model });
      const worstCase = {
        inputTokens: inputBound(request.system, request.turns),
        outputTokens: request.maxOutputTokens,
        cachedInputTokens: 0,
      };
      const { actualUsd } = await deps.guard.settle(reservation.id, reply.usage ?? worstCase, {
        estimated: reply.usage === null,
      });
      return { ...reply, costUsd: actualUsd };
    } catch (error) {
      await deps.guard.fail(reservation.id, error instanceof ProviderError ? error.usage : null);
      throw error;
    }
  };
}
