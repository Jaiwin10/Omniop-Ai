import { describe, expect, it, vi } from 'vitest';
import { MAX_OUTPUT_TOKENS } from './prompt';
import { finishingTools, MAX_CALLS_PER_ROUND, MAX_TOOL_ROUNDS, replyBounds } from './stream';
import { CATALOG_TOOLS, TOOL_RESULT_MAX_BYTES } from './tools';

describe('reply spend bounds', () => {
  it('without tools, two calls (a blank reply is tried once more): the conversation and a reply each', () => {
    expect(replyBounds(1_000)).toEqual({ inputTokens: 2_000, outputTokens: 2 * MAX_OUTPUT_TOKENS });
  });

  it('with tools, every round resends everything before it, plus the largest results', () => {
    // The lookup rounds, the cost-only finishing round, the final round, and one more try
    // with every result if the reply is still blank.
    const toolRounds = MAX_TOOL_ROUNDS + 1;
    const rounds = toolRounds + 2;
    const bounds = replyBounds(1_000, { specs: CATALOG_TOOLS });
    expect(bounds.outputTokens).toBe(rounds * MAX_OUTPUT_TOKENS);
    // At least: each round's conversation, and the results of every earlier round.
    const results = MAX_CALLS_PER_ROUND * TOOL_RESULT_MAX_BYTES;
    const earlier = (toolRounds * (toolRounds + 1)) / 2 + toolRounds;
    expect(bounds.inputTokens).toBeGreaterThanOrEqual(rounds * 1_000 + earlier * results);
  });

  it('the finishing round offers only the cost tool, and refuses anything else', async () => {
    const run = vi.fn(async () => '{"perMonthUsd":"1.00"}');
    const finishing = finishingTools({ specs: CATALOG_TOOLS, run });
    expect(finishing?.specs.map((spec) => spec.name)).toEqual(['estimate_cost']);
    expect(await finishing?.run({ id: 'a', name: 'search_models', args: {} })).toMatch(/over/);
    expect(run).not.toHaveBeenCalled();
    await finishing?.run({ id: 'b', name: 'estimate_cost', args: {} });
    expect(run).toHaveBeenCalledTimes(1);
    expect(finishingTools({ specs: [], run })).toBeUndefined();
  });
});
