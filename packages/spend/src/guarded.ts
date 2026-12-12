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
      const reply = await collectStream(deps.provider, { ...request, model: deps.model.model });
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
