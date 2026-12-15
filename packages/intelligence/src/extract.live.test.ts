import { readFileSync, writeFileSync } from 'node:fs';
import { createGeminiProvider, type Usage } from '@omniop/providers';
import { guardedGenerate, openEvaluationGuard } from '@omniop/spend';
import { describe, expect, it } from 'vitest';
import { extractBrief } from './extract';

// Opt-in: LIVE_PROVIDER_TESTS=1 with GEMINI_API_KEY and DATABASE_URL (a database with the registry
// ingested). Reports capability precision and recall on the evaluation set. Every call goes through
// the spend guard as workflow `evaluation`, so it counts toward the monthly cap and its exact cost
// is in the ledger (KI-45).
const live =
  process.env.LIVE_PROVIDER_TESTS === '1' &&
  Boolean(process.env.GEMINI_API_KEY) &&
  Boolean(process.env.DATABASE_URL);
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
    const spend = openEvaluationGuard();
    const generate = guardedGenerate({
      guard: spend.guard,
      provider,
      model: { provider: 'google', model: MODEL },
      userId: null,
      workspaceId: null,
      workflow: 'evaluation',
    });
    let costUsd = 0;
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
          const reply = await generate(request);
          costUsd += Number(reply.costUsd);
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
      /** As recorded in the spend ledger (workflow `evaluation`). */
      costUsd,
      perCase,
    };
    await spend.close();
    if (process.env.EVAL_OUT) writeFileSync(process.env.EVAL_OUT, JSON.stringify(report, null, 2));
    expect(invalid).toBeLessThan(cases.length);
  });
});

// Messages people really typed on the home page (2026-12-13): greetings and questions must open a
// normal chat, while short project ideas must still become projects (ADR-063).
const NOT_PROJECTS = ['hello', 'hey', 'whats up', 'how do i exist in a relationship', 'thanks!'];
const PROJECTS = [
  'Can I build a resume screener for free?',
  'A hiring tool that ranks candidates for a job',
  'a booking app',
];

describe.skipIf(!live)('greetings are not projects (live)', () => {
  it('tells greetings and questions apart from short project ideas', {
    timeout: 120_000,
  }, async () => {
    const provider = createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY ?? '' });
    const spend = openEvaluationGuard();
    const generate = guardedGenerate({
      guard: spend.guard,
      provider,
      model: { provider: 'google', model: MODEL },
      userId: null,
      workspaceId: null,
      workflow: 'evaluation',
    });
    const outcome = async (text: string) => {
      await pause();
      const result = await extractBrief(
        async (r) => ({ text: (await generate(r)).text }),
        text,
        MODEL,
      );
      return result.ok ? 'project' : result.reason;
    };
    const seen: Record<string, string> = {};
    for (const text of [...NOT_PROJECTS, ...PROJECTS]) seen[text] = await outcome(text);
    await spend.close();
    expect(seen).toEqual({
      ...Object.fromEntries(NOT_PROJECTS.map((text) => [text, 'not_a_project'])),
      ...Object.fromEntries(PROJECTS.map((text) => [text, 'project'])),
    });
  });
});
