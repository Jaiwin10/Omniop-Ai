import { describe, expect, it } from 'vitest';
import { MAX_OUTPUT_TOKENS } from './prompt';
import { MAX_CALLS_PER_ROUND, MAX_TOOL_ROUNDS, replyBounds } from './stream';
import { CATALOG_TOOLS, TOOL_RESULT_MAX_BYTES } from './tools';

describe('reply spend bounds', () => {
  it('without tools, one call: the conversation and one full reply', () => {
    expect(replyBounds(1_000)).toEqual({ inputTokens: 1_000, outputTokens: MAX_OUTPUT_TOKENS });
  });

  it('with tools, every round resends everything before it, plus the largest results', () => {
    const rounds = MAX_TOOL_ROUNDS + 1;
    const bounds = replyBounds(1_000, { specs: CATALOG_TOOLS });
    expect(bounds.outputTokens).toBe(rounds * MAX_OUTPUT_TOKENS);
    // At least: each round's conversation, and the results of every earlier round.
    const results = MAX_CALLS_PER_ROUND * TOOL_RESULT_MAX_BYTES;
    const earlier = (MAX_TOOL_ROUNDS * rounds) / 2;
    expect(bounds.inputTokens).toBeGreaterThanOrEqual(rounds * 1_000 + earlier * results);
  });
});
