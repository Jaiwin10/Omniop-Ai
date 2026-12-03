import {
  collectStream,
  type GenerateRequest,
  type ModelProvider,
  ProviderError,
} from '@omniop/providers';
import { inputBound, type RefusalReason, type SpendGuard, type Workflow } from '@omniop/spend';

/** The spend guard said no before any call was made. */
export class GuardRefusal extends Error {
  constructor(readonly reason: RefusalReason) {
    super(`AI call refused: ${reason}`);
    this.name = 'GuardRefusal';
  }
}

/**
 * A `generate` whose every call reserves its worst case first and records the real cost after;
 * a provider failure is recorded as failed and rethrown as the original ProviderError.
 */
export function guardedGenerate(deps: {
  guard: SpendGuard;
  provider: ModelProvider;
  model: { provider: string; model: string };
  userId: string;
  workspaceId: string;
  workflow: Workflow;
}) {
  return async (request: GenerateRequest): Promise<{ text: string }> => {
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
      await deps.guard.settle(reservation.id, reply.usage ?? worstCase, {
        estimated: reply.usage === null,
      });
      return { text: reply.text };
    } catch (error) {
      await deps.guard.fail(reservation.id, error instanceof ProviderError ? error.usage : null);
      throw error;
    }
  };
}
