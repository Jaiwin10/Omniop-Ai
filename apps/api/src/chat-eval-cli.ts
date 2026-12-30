// Measures the chat on the real model, through the real API in this process:
//   pnpm eval:chat [--split dev|holdout|all] [--only id,id] [--model gemini-3.5-flash-lite]
//                  [--system file] [--out file] [--pause-ms n]
// Needs DATABASE_URL (a development database with the registry ingested and exchange rates; the
// chat's spend guard records every call as workflow `chat` for the admin test user) and
// GEMINI_API_KEY. In the development container also set NODE_USE_ENV_PROXY=1 (KI-37).
// `--system` tries another chat prompt in place of SYSTEM_PROMPT without changing the code.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { splitFollowUps } from '@omniop/contracts';
import { createDatabase } from '@omniop/db';
import { createGeminiProvider, type ModelProvider } from '@omniop/providers';
import {
  type ChatCase,
  type ChatResult,
  checkReply,
  parseChatCases,
  summarizeChat,
} from './modules/chat/evaluation';
import { SYSTEM_PROMPT } from './modules/chat/prompt';
import { ADMIN, createHarness } from './testing/harness';

const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const split = option('split') ?? 'all';
const only = new Set((option('only') ?? '').split(',').filter(Boolean));
const model = option('model') ?? 'gemini-3.5-flash-lite';
const systemFile = option('system');
const out = option('out');
// Paced under the free plan's per-minute limit: every model round waits this long first.
const pauseMs = Number(option('pause-ms') ?? 5000);

const rescore = option('rescore');
const databaseUrl = process.env.DATABASE_URL;
if (!rescore && (!process.env.GEMINI_API_KEY || !databaseUrl)) {
  console.error('Set GEMINI_API_KEY and DATABASE_URL (registry and exchange rates loaded) first.');
  process.exit(2);
}
if (!['dev', 'holdout', 'all'].includes(split)) {
  console.error('Usage: --split dev|holdout|all');
  process.exit(2);
}

const cases = parseChatCases(
  JSON.parse(
    readFileSync(new URL('./modules/chat/eval/conversations.json', import.meta.url), 'utf8'),
  ),
).filter((c) => (split === 'all' || c.split === split) && (only.size === 0 || only.has(c.id)));

/** What a saved run keeps per conversation, so it can be checked again (`--rescore`). */
type Saved = ChatResult & { error?: string; sources?: string[]; person?: string[] };

if (rescore) {
  // Checks a saved run again against the current expectations, with no model calls.
  const saved = JSON.parse(readFileSync(rescore, 'utf8')) as Record<string, unknown> & {
    results: Saved[];
  };
  const byId = new Map(cases.map((c) => [c.id, c]));
  const results: ChatResult[] = saved.results.flatMap((r) => {
    const c = byId.get(r.id);
    if (!c || !r.sources) return [];
    return [
      {
        ...checkReply(c, {
          text: r.text,
          ...(r.error ? { error: r.error } : {}),
          lookups: r.lookups,
          sources: r.sources,
          person: r.person ?? c.turns,
        }),
        calls: r.calls,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        ms: r.ms,
      },
    ];
  });
  for (const r of results)
    console.log(`  ${r.id.padEnd(20)} ${r.ok ? 'pass' : `FAIL ${r.failures.join('; ')}`}`);
  const summary = summarizeChat(results);
  console.log(JSON.stringify({ summary }, null, 2));
  if (out) {
    const { results: _r, summary: _s, bySplit: _b, ...meta } = saved;
    const bySplit = Object.fromEntries(
      (['dev', 'holdout'] as const).map((s) => [
        s,
        summarizeChat(results.filter((r) => r.split === s)),
      ]),
    );
    writeFileSync(
      out,
      JSON.stringify({ ...meta, rescoredFrom: rescore, summary, bySplit, results }, null, 2),
    );
  }
  process.exit(0);
}
const prompt = systemFile ? readFileSync(systemFile, 'utf8').trim() : SYSTEM_PROMPT;
const promptSha = createHash('sha256').update(prompt).digest('hex').slice(0, 12);

/** What the recorder saw while one conversation ran. */
const fresh = () => ({
  calls: 0,
  inputTokens: 0,
  outputTokens: 0,
  ms: 0,
  sources: new Set<string>(),
});
let seen = fresh();

const gemini = createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY ?? '' });
/** The real provider, recording every lookup result the model is given and each call's usage. */
const recorded: ModelProvider = {
  id: gemini.id,
  async *stream(request) {
    await new Promise((resolve) => setTimeout(resolve, pauseMs));
    seen.calls += 1;
    const system =
      request.system?.startsWith(SYSTEM_PROMPT) === true
        ? prompt + request.system.slice(SYSTEM_PROMPT.length)
        : request.system;
    if (system) seen.sources.add(system);
    for (const turn of request.turns)
      for (const result of turn.toolResults ?? []) seen.sources.add(result.content);
    const started = performance.now();
    try {
      for await (const event of gemini.stream({ ...request, ...(system ? { system } : {}) })) {
        if (event.type === 'done' && event.usage) {
          seen.inputTokens += event.usage.inputTokens;
          seen.outputTokens += event.usage.outputTokens;
        }
        yield event;
      }
    } finally {
      seen.ms += Math.round(performance.now() - started);
    }
  },
  generate: (request) => gemini.generate(request),
  health: () => gemini.health(),
};

type SseEvent = { event: string; data: Record<string, unknown> };
const parseSse = (payload: string): SseEvent[] =>
  payload
    .split('\n\n')
    .filter((block) => block.trim())
    .map((block) => ({
      event: /^event: (.+)$/m.exec(block)?.[1] ?? '',
      data: JSON.parse(/^data: (.+)$/m.exec(block)?.[1] ?? '{}'),
    }));

const database = createDatabase(databaseUrl ?? '', { max: 4 });
const startedAt = new Date();
const results: ChatResult[] = [];
let stopped = false;
try {
  const h = await createHarness(database, {
    env: { aiChatModel: { provider: 'google', model } },
    provider: recorded,
  });
  const cookie = await h.signInAs(ADMIN);
  console.log(`${cases.length} conversations on ${model}, prompt ${promptSha}`);
  let errorsInARow = 0;
  for (const c of cases as ChatCase[]) {
    seen = fresh();
    const conversation = (await h.send('POST', '/v1/chat/conversations', {}, cookie)).json();
    let lookups = 0;
    let error: string | undefined;
    for (const [index, text] of c.turns.entries()) {
      const response = await h.send(
        'POST',
        `/v1/chat/conversations/${conversation.id}/messages`,
        { text },
        cookie,
      );
      const events = parseSse(response.payload);
      const failed = response.statusCode >= 400 ? `http ${response.statusCode}` : undefined;
      const streamError = events.find((e) => e.event === 'error')?.data.code;
      if (failed || streamError) {
        error = String(failed ?? streamError);
        break;
      }
      if (index === c.turns.length - 1) lookups = events.filter((e) => e.event === 'lookup').length;
    }
    const detail = (await h.get(`/v1/chat/conversations/${conversation.id}`, cookie)).json();
    const last = (detail.messages as { role: string; content: string }[])
      .filter((m) => m.role === 'assistant')
      .at(-1);
    const result: ChatResult = {
      ...checkReply(c, {
        text: splitFollowUps(last?.content ?? '').text,
        ...(error ? { error } : {}),
        lookups,
        sources: [...seen.sources],
        person: c.turns,
      }),
      calls: seen.calls,
      inputTokens: seen.inputTokens,
      outputTokens: seen.outputTokens,
      ms: seen.ms,
    };
    results.push({
      ...result,
      ...(error ? { error } : {}),
      sources: [...seen.sources],
      person: c.turns,
    } as Saved);
    await h.send('DELETE', `/v1/chat/conversations/${conversation.id}`, undefined, cookie);
    console.log(
      `  ${c.id.padEnd(20)} ${result.ok ? 'pass' : `FAIL ${result.failures.join('; ')}`}` +
        ` (${result.lookups} lookups, ${result.calls} calls)`,
    );
    errorsInARow = error ? errorsInARow + 1 : 0;
    if (errorsInARow >= 2) {
      stopped = true;
      console.log('Stopped: the provider kept failing (often a used-up daily quota).');
      break;
    }
  }
  await h.app.close();
} finally {
  const { rows } = await database.pool.query(
    `select count(*)::int as replies, coalesce(sum(coalesce(actual_usd, reserved_usd)), 0)::text as usd
     from ai_spend_ledger where workflow = 'chat' and created_at >= $1`,
    [startedAt],
  );
  const ledger = rows[0];
  const summary = summarizeChat(results);
  const bySplit = Object.fromEntries(
    (['dev', 'holdout'] as const).map((s) => [
      s,
      summarizeChat(results.filter((r) => r.split === s)),
    ]),
  );
  console.log(JSON.stringify({ summary, bySplit, ledger }, null, 2));
  if (out) {
    writeFileSync(
      out,
      JSON.stringify(
        {
          model,
          promptSha,
          prompt: systemFile ?? 'prompt.ts',
          split,
          stopped,
          at: startedAt.toISOString(),
          summary,
          bySplit,
          ledger,
          results,
        },
        null,
        2,
      ),
    );
    console.log(`Report: ${out}`);
  }
  await database.close();
}
