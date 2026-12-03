import { readFileSync, writeFileSync } from 'node:fs';
import { collectStream, createGeminiProvider, type Usage } from '@omniop/providers';
import { describe, expect, it } from 'vitest';
import { extractBrief } from './extract';

// Opt-in: LIVE_PROVIDER_TESTS=1 with GEMINI_API_KEY. Reports capability precision and recall on
// the evaluation set, and the tokens used (priced from the registry when recorded).
const live = process.env.LIVE_PROVIDER_TESTS === '1' && Boolean(process.env.GEMINI_API_KEY);
const MODEL = process.env.EVAL_MODEL ?? 'gemini-3.5-flash-lite';
// Paced to stay under the provider's per-minute request limit.
const PAUSE_MS = Number(process.env.EVAL_PAUSE_MS ?? 5000);
const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
const cases = JSON.parse(
  readFileSync(new URL('../eval/descriptions.json', import.meta.url), 'utf8'),
) as { id: string; description: string; expected: string[] }[];

describe.skipIf(!live)('extraction evaluation (live)', () => {
  it('extracts capabilities from the evaluation set', { timeout: 300_000 }, async () => {
    const provider = createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY ?? '' });
    const usage: Usage = { inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 };
    let calls = 0;
    let truePositive = 0;
    let predicted = 0;
    let expected = 0;
    let invalid = 0;
    const perCase: { id: string; hits: number; expected: number; extra: string[] }[] = [];
    for (const c of cases) {
      const result = await extractBrief(
        async (request) => {
          calls += 1;
          await pause();
          const reply = await collectStream(provider, request);
          usage.inputTokens += reply.usage?.inputTokens ?? 0;
          usage.outputTokens += reply.usage?.outputTokens ?? 0;
          return { text: reply.text };
        },
        c.description,
        MODEL,
      ).catch((error: unknown) => ({ ok: false as const, error: String(error) }));
      expected += c.expected.length;
      if (!result.ok) {
        invalid += 1;
        perCase.push({
          id: c.id,
          hits: 0,
          expected: c.expected.length,
          extra: ['error' in result ? `(provider error: ${result.error})` : '(invalid output)'],
        });
        continue;
      }
      const got = new Set(result.brief.capabilities.map((x) => x.id as string));
      predicted += got.size;
      const hits = c.expected.filter((id) => got.has(id)).length;
      truePositive += hits;
      perCase.push({
        id: c.id,
        hits,
        expected: c.expected.length,
        extra: [...got].filter((id) => !c.expected.includes(id)),
      });
    }
    const precision = predicted ? truePositive / predicted : 0;
    const recall = expected ? truePositive / expected : 0;
    const report = {
      model: MODEL,
      cases: cases.length,
      invalid,
      calls,
      precision,
      recall,
      usage,
      perCase,
    };
    if (process.env.EVAL_OUT) writeFileSync(process.env.EVAL_OUT, JSON.stringify(report, null, 2));
    expect(invalid).toBeLessThan(cases.length);
  });
});
