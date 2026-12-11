import { describe, expect, it } from 'vitest';
import { createGeminiProvider } from './gemini';

// Opt-in: LIVE_PROVIDER_TESTS=1 with GEMINI_API_KEY set. One tiny call to Omniop's default chat
// model (USD 0.30 / 2.50 per 1M tokens on 2026-12-02): well under USD 0.0001. App calls go through the spend
// guard; this adapter-level check is recorded in TEST_STATUS.md with its token counts.
const live = process.env.LIVE_PROVIDER_TESTS === '1' && Boolean(process.env.GEMINI_API_KEY);

describe.skipIf(!live)('Gemini adapter against the live API', () => {
  it('streams a short reply with usage', async () => {
    const provider = createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY ?? '' });
    const deltas: string[] = [];
    let usage = null;
    for await (const event of provider.stream({
      model: 'gemini-3.5-flash-lite',
      turns: [{ role: 'user', text: 'Reply with the single word: ready' }],
      maxOutputTokens: 32,
    })) {
      if (event.type === 'delta') deltas.push(event.text);
      else if (event.type === 'done') usage = event.usage;
    }
    expect(deltas.join('').toLowerCase()).toContain('ready');
    expect(usage).toMatchObject({
      inputTokens: expect.any(Number),
      outputTokens: expect.any(Number),
    });
    console.info('live usage', usage);
  });
});
