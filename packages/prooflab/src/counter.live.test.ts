import type { ProjectBrief } from '@omniop/contracts';
import { COUNTER } from '@omniop/contracts';
import { providerFor } from '@omniop/providers';
import { guardedGenerate, openEvaluationGuard } from '@omniop/spend';
import { describe, expect, it } from 'vitest';
import { counterSystem, jobFromBrief } from './counter';

// Opt-in: LIVE_PROVIDER_TESTS=1 with GEMINI_API_KEY and DATABASE_URL (registry ingested). Asks real
// models what the counter asks, before and after a note, through the spend guard (KI-45).
const live =
  process.env.LIVE_PROVIDER_TESTS === '1' &&
  Boolean(process.env.GEMINI_API_KEY) &&
  Boolean(process.env.DATABASE_URL);
const MODELS = (process.env.COUNTER_MODELS ?? 'gemini-3.5-flash-lite').split(',');
const brief = {
  summary: 'A chat assistant for a small bakery that answers customers.',
  capabilities: [],
  integrations: [],
  constraints: [],
  skippedQuestions: [],
} as ProjectBrief;

describe.skipIf(!live)('the counter with real models (live)', () => {
  it.each(MODELS)(
    '%s answers as the shop, and follows a note',
    { timeout: 60_000 },
    async (model) => {
      const spend = openEvaluationGuard();
      const generate = guardedGenerate({
        guard: spend.guard,
        provider: providerFor('google', process.env.GEMINI_API_KEY ?? ''),
        model: { provider: 'google', model },
        userId: null,
        workspaceId: null,
        workflow: 'evaluation',
      });
      const ask = async (text: string, notes: string[]) => {
        const reply = await generate({
          model,
          system: counterSystem(jobFromBrief(brief), notes),
          turns: [{ role: 'user', text }],
          maxOutputTokens: COUNTER.maxOutputTokens,
        });
        console.info(JSON.stringify({ model, notes, reply: reply.text, costUsd: reply.costUsd }));
        return reply.text;
      };
      try {
        expect((await ask('Are you open on Monday?', [])).trim()).not.toBe('');
        const taught = await ask('Are you open on Monday?', ["We're closed on Mondays"]);
        expect(taught.toLowerCase()).toMatch(/closed|not open|aren't open/);
      } finally {
        await spend.close();
      }
    },
  );
});
