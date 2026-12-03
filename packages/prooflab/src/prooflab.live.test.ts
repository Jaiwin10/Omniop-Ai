import { providerFor } from '@omniop/providers';
import { costNano, fromNano } from '@omniop/spend/money';
import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';

// Opt-in: LIVE_PROVIDER_TESTS=1 with GEMINI_API_KEY. Runs two examples through the real Gemini
// adapter the way a ProofLab run does (catalog price USD 0.30 / 2.50 per million, registry
// 2026-12-03) and reports measured usage and cost.
const live = process.env.LIVE_PROVIDER_TESTS === '1' && Boolean(process.env.GEMINI_API_KEY);
const MODEL = process.env.EVAL_MODEL ?? 'gemini-3.5-flash-lite';
const PRICE = { inputPerM: '0.30', outputPerM: '2.50' };

describe.skipIf(!live)('ProofLab on a real provider (live)', () => {
  it('measures answers, usage and cost', { timeout: 60_000 }, async () => {
    const provider = providerFor('google', process.env.GEMINI_API_KEY ?? '');
    expect(await provider.health()).toBe(true);
    const cases = [
      {
        input: 'What is the capital of France? Reply with the city name only.',
        expected: { kind: 'exact' as const, value: 'Paris' },
      },
      {
        input: 'Return a JSON object with fields "city" and "country" for Rome.',
        expected: { kind: 'json' as const, required: ['city', 'country'] },
      },
    ];
    let total = 0n;
    const report = [];
    for (const c of cases) {
      const started = performance.now();
      const reply = await provider.generate({
        model: MODEL,
        turns: [{ role: 'user', text: c.input }],
        maxOutputTokens: 128,
      });
      expect(reply.usage).not.toBeNull();
      const cost = costNano(
        PRICE,
        reply.usage ?? { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 },
      );
      total += cost;
      report.push({
        verdict: evaluate(c.expected, reply.text),
        latencyMs: Math.round(performance.now() - started),
        usage: reply.usage,
        costUsd: fromNano(cost),
      });
    }
    console.info(JSON.stringify({ model: MODEL, report, totalUsd: fromNano(total) }));
    expect(total).toBeLessThan(10_000_000n); // under USD 0.01
  });
});
