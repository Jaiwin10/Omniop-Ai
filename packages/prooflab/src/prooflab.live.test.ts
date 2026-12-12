import { providerFor } from '@omniop/providers';
import { guardedGenerate, openEvaluationGuard } from '@omniop/spend';
import { fromNano, toNano } from '@omniop/spend/money';
import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';

// Opt-in: LIVE_PROVIDER_TESTS=1 with GEMINI_API_KEY and DATABASE_URL (registry ingested). Runs two
// examples through the real Gemini adapter the way a ProofLab run does and reports measured usage
// and cost. The key here is Omniop's, not a person's, so calls go through the spend guard as
// workflow `evaluation` and are priced from the registry (KI-45).
const live =
  process.env.LIVE_PROVIDER_TESTS === '1' &&
  Boolean(process.env.GEMINI_API_KEY) &&
  Boolean(process.env.DATABASE_URL);
const MODEL = process.env.EVAL_MODEL ?? 'gemini-3.5-flash-lite';

describe.skipIf(!live)('ProofLab on a real provider (live)', () => {
  it('measures answers, usage and cost', { timeout: 60_000 }, async () => {
    const provider = providerFor('google', process.env.GEMINI_API_KEY ?? '');
    expect(await provider.health()).toBe(true);
    const spend = openEvaluationGuard();
    const generate = guardedGenerate({
      guard: spend.guard,
      provider,
      model: { provider: 'google', model: MODEL },
      userId: null,
      workspaceId: null,
      workflow: 'evaluation',
    });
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
      const reply = await generate({
        model: MODEL,
        turns: [{ role: 'user', text: c.input }],
        maxOutputTokens: 128,
      });
      expect(reply.usage).not.toBeNull();
      const cost = toNano(reply.costUsd);
      total += cost;
      report.push({
        verdict: evaluate(c.expected, reply.text),
        latencyMs: Math.round(performance.now() - started),
        usage: reply.usage,
        costUsd: fromNano(cost),
      });
    }
    await spend.close();
    console.info(JSON.stringify({ model: MODEL, report, totalUsd: fromNano(total) }));
    expect(total).toBeLessThan(10_000_000n); // under USD 0.01
  });
});
