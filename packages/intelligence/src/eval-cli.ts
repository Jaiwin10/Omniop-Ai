// Measures how well descriptions become briefs on the real model (KI-43):
//   pnpm eval:extraction [--split dev|holdout|all] [--only id,id] [--repeat n]
//                        [--model gemini-3.5-flash-lite] [--system file] [--out file] [--pause-ms n]
//   pnpm eval:extraction --rescore saved.json [--out file]
// Needs DATABASE_URL (a database with the registry ingested, so every call goes through the spend
// guard as workflow `evaluation`) and GEMINI_API_KEY. In the development container also set
// NODE_USE_ENV_PROXY=1 (KI-37). `--system` tries another system prompt without changing the code.
// `--rescore` scores a saved run again against the current labels, with no model calls.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createGeminiProvider, ProviderError } from '@omniop/providers';
import { GuardRefusal, guardedGenerate, openEvaluationGuard } from '@omniop/spend';
import {
  type CaseResult,
  type EvaluationCase,
  type Measured,
  type Outcome,
  parseCases,
  runCases,
  scoreCase,
  summarize,
} from './evaluation';
import { buildExtractionRequest, extractBrief, parseBrief } from './extract';

const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const split = option('split') ?? 'all';
const only = new Set((option('only') ?? '').split(',').filter(Boolean));
const repeat = Number(option('repeat') ?? 1);
const model = option('model') ?? 'gemini-3.5-flash-lite';
const systemFile = option('system');
const out = option('out');
const rescore = option('rescore');
// Paced under the free plan's per-minute limit.
const pauseMs = Number(option('pause-ms') ?? 5000);

if (!['dev', 'holdout', 'all'].includes(split) || !(repeat >= 1)) {
  console.error('Usage: --split dev|holdout|all, --repeat 1 or more.');
  process.exit(2);
}

const all = parseCases(
  JSON.parse(readFileSync(new URL('../eval/cases.json', import.meta.url), 'utf8')),
);

/** One line per case for the console. */
function mark(r: CaseResult): string {
  if (r.outcome === 'error') return `provider error (${r.error})`;
  if (r.kind === 'not_a_project')
    return r.decisionCorrect ? 'not a project, right' : `wrong: became ${r.outcome}`;
  const failed = r.facts.filter((f) => !f.ok).map((f) => f.field);
  return (
    `${r.hits}/${r.required}` +
    (r.missed.length ? ` missed ${r.missed.join(', ')}` : '') +
    (r.wrong.length ? ` wrong ${r.wrong.join(', ')}` : '') +
    (failed.length ? ` facts ${failed.join(', ')}` : '') +
    (r.invented.length ? ` invented ${r.invented.join(', ')}` : '') +
    (r.outcome === 'project' ? '' : ` (${r.outcome})`)
  );
}

/** Prints the summary, overall and per part, and saves the whole run when --out is given. */
function report(results: CaseResult[], meta: Record<string, unknown>) {
  const summary = summarize(results);
  const bySplit = Object.fromEntries(
    (['dev', 'holdout'] as const).map((s) => [s, summarize(results.filter((r) => r.split === s))]),
  );
  console.log(JSON.stringify({ summary, bySplit }, null, 2));
  if (!out) return;
  writeFileSync(out, JSON.stringify({ ...meta, summary, bySplit, results }, null, 2));
  console.log(`Report: ${out}`);
}

if (rescore) {
  const saved = JSON.parse(readFileSync(rescore, 'utf8')) as Record<string, unknown> & {
    results: CaseResult[];
  };
  const byId = new Map(all.map((c) => [c.id, c]));
  const results = saved.results.flatMap((r): CaseResult[] => {
    const c = byId.get(r.id);
    if (!c) return [];
    const outcome: Outcome =
      r.outcome === 'project' && r.brief
        ? { kind: 'project', brief: r.brief }
        : r.outcome === 'error'
          ? { kind: 'error', error: r.error ?? 'unknown' }
          : r.outcome === 'not_a_project'
            ? { kind: 'not_a_project' }
            : { kind: 'invalid' };
    const { calls, inputTokens, outputTokens, costUsd, ms } = r;
    return [
      {
        ...scoreCase(c, outcome),
        calls,
        inputTokens,
        outputTokens,
        costUsd,
        ms,
        ...(r.brief ? { brief: r.brief } : {}),
        ...(r.error ? { error: r.error } : {}),
      },
    ];
  });
  for (const r of results) console.log(`  ${r.id.padEnd(28)} ${mark(r)}`);
  const { results: _r, summary: _s, bySplit: _b, ...meta } = saved;
  report(results, { ...meta, rescoredFrom: rescore });
  process.exit(0);
}

if (!process.env.GEMINI_API_KEY || !process.env.DATABASE_URL) {
  console.error('Set GEMINI_API_KEY and DATABASE_URL (with the registry ingested) first.');
  process.exit(2);
}

const chosen = all.filter(
  (c) => (split === 'all' || c.split === split) && (only.size === 0 || only.has(c.id)),
);
const system = systemFile ? readFileSync(systemFile, 'utf8') : undefined;
const promptUsed = system ?? (buildExtractionRequest('', model).system as string);
const promptSha = createHash('sha256').update(promptUsed).digest('hex').slice(0, 12);

const provider = createGeminiProvider({ apiKey: process.env.GEMINI_API_KEY });
const spend = openEvaluationGuard();
const generate = guardedGenerate({
  guard: spend.guard,
  provider,
  model: { provider: 'google', model },
  userId: null,
  workspaceId: null,
  workflow: 'evaluation',
});
const pause = () => new Promise((resolve) => setTimeout(resolve, pauseMs));

async function extract(c: EvaluationCase): Promise<Measured & { repairs?: string[] }> {
  const usage = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, ms: 0 };
  const replies: string[] = [];
  /** Why the first reply needed a repair call, if it did. */
  const repairs = () => {
    const first = replies[0];
    if (replies.length < 2 || first === undefined) return {};
    const parsed = parseBrief(first, c.description);
    return parsed.ok ? {} : { repairs: parsed.errors };
  };
  try {
    const result = await extractBrief(
      async (request) => {
        await pause();
        usage.calls += 1;
        const started = performance.now();
        const reply = await generate(system ? { ...request, system } : request);
        usage.ms += Math.round(performance.now() - started);
        usage.inputTokens += reply.usage?.inputTokens ?? 0;
        usage.outputTokens += reply.usage?.outputTokens ?? 0;
        usage.costUsd += Number(reply.costUsd);
        replies.push(reply.text);
        return { text: reply.text };
      },
      c.description,
      model,
    );
    if (result.ok)
      return { ...usage, ...repairs(), outcome: { kind: 'project', brief: result.brief } };
    return {
      ...usage,
      ...repairs(),
      outcome: result.reason === 'not_a_project' ? { kind: 'not_a_project' } : { kind: 'invalid' },
    };
  } catch (error) {
    const reason =
      error instanceof ProviderError
        ? error.kind
        : error instanceof GuardRefusal
          ? `refused: ${error.reason}`
          : String(error);
    return { ...usage, outcome: { kind: 'error', error: reason } };
  }
}

const runs: { results: CaseResult[]; stopped: boolean }[] = [];
const at = new Date().toISOString();
try {
  for (let round = 1; round <= repeat; round += 1) {
    console.log(
      `Round ${round}/${repeat}: ${chosen.length} cases on ${model}, prompt ${promptSha}`,
    );
    const run = await runCases(chosen, extract, {
      onResult: (r) => console.log(`  ${r.id.padEnd(28)} ${mark(r)}`),
    });
    runs.push(run);
    if (run.stopped) {
      console.log('Stopped: the provider kept failing (often a used-up daily quota).');
      break;
    }
  }
} finally {
  await spend.close();
}

report(
  runs.flatMap((r) => r.results),
  {
    model,
    promptSha,
    prompt: systemFile ?? 'extract.ts',
    split,
    repeat,
    stopped: runs.some((r) => r.stopped),
    at,
  },
);
