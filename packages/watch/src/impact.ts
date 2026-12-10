import type { Choice, CostImpact, ModelFacts } from '@omniop/contracts';
import { costNano, fromNano } from '@omniop/spend/money';

const monthly = (c: Choice, inputPerM: string, outputPerM: string) =>
  costNano(
    { inputPerM, outputPerM },
    {
      inputTokens: c.callsPerMonth * c.tokensInPerCall,
      outputTokens: c.callsPerMonth * c.tokensOutPerCall,
      cachedInputTokens: 0,
    },
  );

/**
 * Monthly cost of an option's model parts at the prices it was designed with and at today's,
 * with the same calls and tokens per call. An unknown price makes the "after" unknown.
 */
export function costImpact(
  choices: readonly Choice[],
  current: ReadonlyMap<string, ModelFacts>,
): CostImpact {
  let before = 0n;
  let after: bigint | null = 0n;
  const parts: CostImpact['parts'] = [];
  for (const c of choices) {
    if (c.kind !== 'model' || !c.model) continue;
    const was = monthly(c, c.model.inputPerM, c.model.outputPerM);
    const facts = current.get(c.model.offeringId);
    const now =
      facts?.present && facts.inputPerM !== null && facts.outputPerM !== null
        ? monthly(c, facts.inputPerM, facts.outputPerM)
        : null;
    before += was;
    after = after === null || now === null ? null : after + now;
    parts.push({
      componentId: c.componentId,
      componentName: c.componentName,
      beforeUsd: fromNano(was),
      afterUsd: now === null ? null : fromNano(now),
    });
  }
  return { beforeUsd: fromNano(before), afterUsd: after === null ? null : fromNano(after), parts };
}
