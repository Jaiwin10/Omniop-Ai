import type { TwinGuard } from '@omniop/contracts';
import {
  type AiCall,
  askingSpots,
  type Endpoint,
  endpoints,
  findCalls,
  inside,
  loopAround,
  reachesAi,
} from './collect';
import type { Plan, PlanModel } from './plan';
import { findKeys, hideKeys } from './secrets';
import {
  Code,
  callee,
  children,
  entries,
  isCode,
  isFunction,
  type Node,
  positional,
  Source,
  type SourceFile,
  type Spot,
  walk,
} from './syntax';

export type RuleId =
  | 'exposed-key'
  | 'key-in-browser'
  | 'ai-in-browser'
  | 'open-endpoint'
  | 'no-use-limit'
  | 'user-text-in-instructions'
  | 'endless-loop'
  | 'call-for-each'
  | 'no-answer-limit'
  | 'answer-limit-over-plan'
  | 'retries-over-plan'
  | 'steps-over-plan'
  | 'model-not-planned'
  | 'model-retired'
  | 'model-retiring'
  | 'model-unknown'
  | 'model-moving'
  | 'model-scattered'
  | 'changing-instructions'
  | 'changing-tools'
  | 'cache-not-asked';

/** `fix`: this is wrong. `check`: it may be, a person has to look. `tip`: worth knowing. */
export type Level = 'fix' | 'check' | 'tip';
export type Edit = { path: string; from: number; to: number; text: string };
export type Finding = {
  rule: RuleId;
  level: Level;
  path: string;
  line: number;
  /** The line as written, with keys cut short. */
  code: string;
  detail: Record<string, string | number>;
  /** A change that is certain, when there is one. */
  edit?: Edit;
};

/** Public facts about a model from Omniop's catalogue. */
export type ModelFacts = {
  providerId: string;
  modelKey: string;
  displayName: string;
  inputPerM?: string;
  outputPerM?: string;
  deprecated?: boolean;
  retirementDate?: string;
  /** Who says so and when it was last confirmed, for the retirement facts. */
  source?: string;
  confirmedAt?: string;
};
/** Name as written in the code → facts; `null` means looked up and not known. */
export type Catalogue = Record<string, ModelFacts | null>;

export type FoundCall = {
  path: string;
  line: number;
  library: string;
  models: string[];
  answerLimit: number | 'set' | 'none' | 'unseen';
};
/** One planned limit: seen in the code, missing from it, or not something reading can settle. */
export type LimitCheck = {
  guard: TwinGuard;
  value: number;
  state: 'built' | 'missing' | 'unseen';
};
export type Report = {
  files: number;
  skipped: string[];
  /** Files the parser could not read completely; findings there may be missing. */
  partly: string[];
  calls: FoundCall[];
  findings: Finding[];
  limits: LimitCheck[];
  plan: string | null;
  /** False when model names could not be looked up, so nothing is said about prices or dates. */
  lookedUp: boolean;
};

export type Project = {
  code: Code;
  others: SourceFile[];
  calls: AiCall[];
  skipped: string[];
};

const isTest = (path: string) =>
  /(^|\/)(tests?|__tests__|spec|e2e|fixtures?|mocks?|examples?)\/|\.(test|spec|stories)\.|(^|\/)(test_[^/]*|conftest)\.py$/i.test(
    path,
  );

/** Reads every file into facts. Nothing is run. `readText` files are only searched for keys. */
export function readProject(files: SourceFile[], skipped: string[] = []): Project {
  const code = new Code(files.filter((f) => isCode(f.path)).map((f) => new Source(f)));
  return {
    code,
    others: files.filter((f) => !isCode(f.path)),
    calls: findCalls(code).filter((c) => !isTest(c.source.path)),
    skipped,
  };
}

/** The model names worth looking up: the only thing that leaves the person's computer. */
export const modelNames = (project: Project): string[] =>
  [...new Set(project.calls.flatMap((c) => c.models))].sort();

// ── Small readers ───────────────────────────────────────────────────────────

const bare = (name: string) => name.toLowerCase().replace(/^.*\//, '');
/** `gpt-x-2026-03-17` is the dated name of `gpt-x`. */
const undated = (name: string) => bare(name).replace(/-(\d{4}-\d{2}-\d{2}|\d{8}|latest)$/, '');
const sameModel = (a: string, b: string) => bare(a) === bare(b) || undated(a) === undated(b);

const CHANGING =
  /^(new Date\(|Date\.now\(|Date\(|Math\.random\(|performance\.now\(|(crypto\.)?randomUUID\(|nanoid\(|uuid(v\d)?\(|(datetime\.)?datetime\.(now|utcnow|today)\(|time\.time\(|(uuid\.)?uuid\d\(|random\.\w+\(|secrets\.token)/;
/** A date without the time changes once a day: reuse still works in between. */
const DAY_ONLY =
  /toDateString|toLocaleDateString|\.slice\(0, ?10\)|\.split\(["']T["']\)|%Y-%m-%d["']|:%Y-%m-%d\}|:%B|\.date\(\)|date\.today/;
const TYPED =
  /\b(req|request)\.(body|query|params|json|form|args|data)\b|\bformData\.get\(|searchParams\.get\(|^input\(/;

/**
 * Looks through an expression, what its names stand for and the functions it calls. Functions that
 * are only passed along, such as what a tool does when it is used, are not part of the value.
 */
function seek(code: Code, spot: Spot, wanted: (at: Spot) => boolean): Spot | null {
  const seen = new Set<string>();
  const visit = ({ source, node }: Spot, depth: number): Spot | null => {
    for (const n of walk(node, (below) => !isFunction(below))) {
      const here = { source, node: n };
      if (wanted(here)) return here;
      if (depth >= 4) continue;
      const next =
        n.name === 'VariableName'
          ? code.resolve(here)
          : n.name === 'CallExpression'
            ? code.functionOf(source, callee(here))
            : undefined;
      if (!next || (next.source === source && next.node.from === n.from)) continue;
      const key = `${next.source.path}:${next.node.from}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const found = visit(next, depth + 1);
      if (found) return found;
    }
    return null;
  };
  return visit(spot, 0);
}

const CHAIN = /^(MemberExpression|CallExpression|FormatReplacement|ParenthesizedExpression)$/;
const changes = ({ source, node }: Spot): boolean => {
  if (!/^(Call|New)Expression$/.test(node.name) || !CHANGING.test(source.of(node))) return false;
  // What is done with it counts too: `new Date().toDateString()` only changes once a day.
  let whole = node;
  while (whole.parent && CHAIN.test(whole.parent.name)) whole = whole.parent;
  return !DAY_ONLY.test(source.of(whole));
};
const typed = ({ source, node }: Spot): boolean =>
  /^(MemberExpression|CallExpression)$/.test(node.name) && TYPED.test(source.of(node));
/** An order that is not the same every time. */
const shuffles = ({ source, node }: Spot): boolean =>
  node.name === 'CallExpression' &&
  (source.python
    ? /^(set\(|random\.(shuffle|sample|choice)|frozenset\()/.test(source.of(node))
    : /(\.sort\(.*Math\.random\(|^_?\.?\w*shuffle\()/s.test(source.of(node)));

const SIGNED =
  /auth(?!or|entication_?error)|session(?!_?id)|signed_?in|logged_?in|current_?user|(get|require|verify|check)_?user|jwt|verify_?(token|key|request|signature)|clerk|login_required|x-api-key|\bsubscription_?check/i;
/** Sending a key to a provider is not checking who calls. */
const withoutHeaders = (text: string) =>
  text.replace(/["']?authorization["']?\s*[:=]\s*(f?["'`][^"'`]*["'`]|\S+)/gi, '');
const LIMITED =
  /rate_?-?limit|limiter|throttl|quota|too_?many|\b429\b|daily_?(limit|uses|cap)|uses_?(today|left)/i;
const SPEND =
  /budget|spend_?(cap|limit)|monthly_?(cap|limit|spend|budget)|cost_?(cap|limit)|usd_?limit/i;
const BROWSER_KEY =
  /\b(NEXT_PUBLIC|VITE|REACT_APP|EXPO_PUBLIC|NUXT_PUBLIC|GATSBY|PUBLIC)_[A-Z0-9_]*(OPENAI|ANTHROPIC|CLAUDE|GEMINI|GOOGLE_AI|GOOGLE_GEN|GROQ|MISTRAL|OPENROUTER|DEEPSEEK|COHERE|LLM|AI)_[A-Z0-9_]*(KEY|SECRET|TOKEN)\b/g;

/** The code without its comments and fixed texts: "authentication failed" is not a check. */
const codeOnly = (source: Source, node: Node = source.root): string => {
  let out = '';
  let at = node.from;
  for (const n of walk(node)) {
    if (n.from < at || !/^(String|.*Comment)$/.test(n.name)) continue;
    // A header's name is worth keeping: `req.headers.get('x-api-key')`.
    if (n.name === 'String' && /^.x-/i.test(source.of(n))) continue;
    out += source.text.slice(at, n.from);
    at = n.to;
  }
  return out + source.text.slice(at, node.to);
};

const MANIFEST = /(^|\/)(package\.json|pyproject\.toml|requirements\.txt)$/;
/** One repository can hold several apps, and a check in one does not protect another. */
function appFinder(files: SourceFile[]): (path: string) => string {
  const roots = files
    .filter((f) => MANIFEST.test(f.path))
    .map((f) => f.path.replace(/[^/]*$/, ''))
    .sort((a, b) => b.length - a.length);
  return (path) => roots.find((root) => path.startsWith(root)) ?? '';
}

/** Long fixed instructions are worth caching; below this the saving is small. About 1,000 tokens. */
const LONG_INSTRUCTIONS = 4000;
/** More automatic attempts than this multiply a provider's bad hour into a bill. */
const MANY_RETRIES = 5;

export type ReviewOptions = { plan?: Plan | null; catalogue?: Catalogue | null; today: string };

/** Holds the facts against each other, the plan and the catalogue. */
export function review(
  project: Project,
  { plan = null, catalogue = null, today }: ReviewOptions,
): Report {
  const { code, calls, others, skipped } = project;
  const findings: Finding[] = [];
  const guards = plan?.guards ?? {};
  const add = (
    rule: RuleId,
    level: Level,
    { source, node }: Spot,
    detail: Finding['detail'] = {},
    edit?: Omit<Edit, 'path'>,
  ) => {
    const line = source.lineOf(node.from);
    if (findings.some((f) => f.rule === rule && f.path === source.path && f.line === line)) return;
    findings.push({
      rule,
      level,
      path: source.path,
      line,
      code: hideKeys(source.lineText(line)).slice(0, 200),
      detail,
      ...(edit ? { edit: { path: source.path, ...edit } } : {}),
    });
  };

  // ── Keys and the browser ──
  const texts = [...code.sources, ...others.map((f) => new PlainText(f))];
  for (const source of texts) {
    const at = (from: number, to: number) => ({
      line: source.lineOf(from),
      code: hideKeys(source.lineText(source.lineOf(from))).slice(0, 200),
      path: source.path,
      to,
    });
    for (const key of findKeys(source.text)) {
      const { path, line, code: text } = at(key.from, key.to);
      findings.push({
        rule: 'exposed-key',
        level: 'fix',
        path,
        line,
        code: text,
        detail: { owner: key.owner },
      });
    }
    if (isTest(source.path)) continue;
    for (const match of source.text.matchAll(BROWSER_KEY)) {
      const { path, line, code: text } = at(match.index, match.index);
      if (findings.some((f) => f.rule === 'key-in-browser' && f.detail.name === match[0])) continue;
      findings.push({
        rule: 'key-in-browser',
        level: 'fix',
        path,
        line,
        code: text,
        detail: { name: match[0] },
      });
    }
  }
  const sources = code.sources.filter((s) => !isTest(s.path));
  for (const source of sources) {
    for (const node of source.calls) {
      const open = entries({ source, node })?.get('dangerouslyAllowBrowser');
      if (open && source.of(open) === 'true') add('ai-in-browser', 'fix', { source, node: open });
    }
  }
  for (const call of calls) {
    if (/^\s*(['"])use client\1/.test(call.source.text)) add('ai-in-browser', 'fix', call);
  }

  // ── Who can call it ──
  const reaching = reachesAi(code, calls);
  const asking = askingSpots(code, calls, reaching).filter((s) => !isTest(s.source.path));
  const everything = sources.map((s) => s.text).join('\n');
  const appOf = appFinder(others);
  const apps = new Map<string, Source[]>();
  for (const s of sources) apps.set(appOf(s.path), [...(apps.get(appOf(s.path)) ?? []), s]);
  for (const own of apps.values()) {
    const text = own.map((s) => codeOnly(s)).join('\n');
    // A check in front of every address cannot be matched to one of them by reading: trust it.
    const guarded =
      own.some(
        (s) => /(^|\/)(middleware|proxy)\.[cm]?[jt]s$/.test(s.path) && SIGNED.test(codeOnly(s)),
      ) ||
      /\.(use|addHook)\([^\n]*(auth(?!or)|session|jwt|requireUser)/i.test(text) ||
      /(FastAPI|APIRouter)\([^)]*dependencies|before_request/.test(text);
    const open: Endpoint[] = own
      .flatMap(endpoints)
      .filter((e) => asking.some((s) => s.source === e.source && inside(e.node, s.node)));
    for (const e of open) {
      if (!guarded && !SIGNED.test(withoutHeaders(codeOnly(e.source, e.node)))) {
        add('open-endpoint', 'check', e, { name: e.name });
      }
    }
    if (open[0] && !LIMITED.test(text)) {
      add('no-use-limit', 'check', open[0], {
        ...(guards.dailyUses ? { planned: guards.dailyUses } : {}),
      });
    }
  }
  const limited =
    LIMITED.test(sources.map((s) => codeOnly(s)).join('\n')) &&
    !findings.some((f) => f.rule === 'no-use-limit');

  // ── Loops ──
  for (const spot of asking) {
    const loop = loopAround(spot);
    if (!loop) continue;
    const at = { source: spot.source, node: loop.kind === 'endless' ? loop.node : spot.node };
    add(
      loop.kind === 'endless' ? 'endless-loop' : 'call-for-each',
      loop.kind === 'endless' ? 'fix' : 'tip',
      at,
      {
        ...(loop.kind === 'endless' && guards.maxSteps ? { planned: guards.maxSteps } : {}),
      },
    );
  }
  for (const source of sources) {
    if (
      !calls.some((c) => c.source === source) &&
      ![...source.modules].some((m) => /openai|anthropic|genai|^ai$|litellm/i.test(m))
    )
      continue;
    for (const node of source.calls) {
      const named = entries({ source, node });
      const retries =
        named?.get('maxRetries') ?? named?.get('max_retries') ?? named?.get('num_retries');
      const count = retries && code.number({ source, node: retries });
      const most = guards.maxRedo ?? MANY_RETRIES;
      if (count && count.value > most) {
        const planned = guards.maxRedo;
        add(
          'retries-over-plan',
          'check',
          count.at,
          { found: count.value, ...(planned === undefined ? {} : { planned }) },
          planned === undefined ? undefined : replace(count.at, String(planned)),
        );
      }
      const steps =
        named?.get('maxSteps') ??
        (/(^|\.)(stepCountIs|isStepCount)$/.test(callee({ source, node }))
          ? positional(node)[0]
          : undefined);
      const stepCount = steps && code.number({ source, node: steps });
      if (stepCount && guards.maxSteps !== undefined && stepCount.value > guards.maxSteps) {
        add(
          'steps-over-plan',
          'fix',
          stepCount.at,
          { found: stepCount.value, planned: guards.maxSteps },
          replace(stepCount.at, String(guards.maxSteps)),
        );
      }
    }
  }

  // ── Each AI call ──
  for (const call of calls) {
    const { sdk, limit, settings, settingsSource, source } = call;
    const planned = guards.maxAnswerTokens;
    if (sdk.kind === 'answer') {
      if (limit === null && !sdk.limitRequired && settings && !settings.open) {
        const edit = planned === undefined ? null : addLimit(call, planned);
        add(
          'no-answer-limit',
          planned === undefined ? 'check' : 'fix',
          { source: settingsSource, node: source === settingsSource ? call.node : settings.node },
          {
            setting: sdk.limit[0]?.split('.').at(-1) ?? '',
            ...(planned === undefined ? {} : { planned }),
          },
          edit ?? undefined,
        );
      }
      if (
        limit?.value !== undefined &&
        limit.at &&
        planned !== undefined &&
        limit.value > planned
      ) {
        add(
          'answer-limit-over-plan',
          'fix',
          limit.at,
          { found: limit.value, planned },
          replace(limit.at, String(planned)),
        );
      }
    }
    for (const system of call.system) {
      const changing = seek(code, system, changes);
      if (changing) add('changing-instructions', 'fix', changing);
      const person = seek(code, system, typed);
      if (person) add('user-text-in-instructions', 'check', person);
      const written = code.resolve(system);
      if (
        sdk.asksForCache &&
        !changing &&
        !/cache_?control/i.test(settingsSource.text) &&
        longText(code, written) > LONG_INSTRUCTIONS
      ) {
        add('cache-not-asked', 'tip', system, { provider: sdk.name });
      }
    }
    if (call.tools) {
      const order = seek(code, call.tools, shuffles);
      if (order) add('changing-tools', 'fix', order);
    }
    checkModels(call);
  }

  const written = calls
    .filter((c) => c.modelAt)
    .map((c) => `${c.modelAt?.source.path}:${c.modelAt?.node.from}`);
  const places = new Set(written).size;
  const scattered = calls.find((c) => c.modelAt);
  if (places >= 3 && scattered?.modelAt)
    add('model-scattered', 'tip', scattered.modelAt, { places });

  function checkModels(call: AiCall) {
    const at = call.modelAt ?? call;
    for (const name of call.models) {
      const facts = catalogue ? catalogue[name] : undefined;
      if (facts === null) add('model-unknown', 'check', at, { model: name });
      if (facts) {
        const dates = {
          ...(facts.source ? { source: facts.source } : {}),
          ...(facts.confirmedAt ? { confirmed: facts.confirmedAt.slice(0, 10) } : {}),
        };
        const until = facts.retirementDate;
        if (until && until <= today)
          add('model-retired', 'fix', at, { model: name, date: until, ...dates });
        else if (until || facts.deprecated)
          add('model-retiring', 'check', at, {
            model: name,
            ...(until ? { date: until } : {}),
            ...dates,
          });
      }
      if (/-latest$/.test(name)) add('model-moving', 'tip', at, { model: name });
      if (!plan || plan.models.length === 0 || plan.models.some((m) => sameModel(m.modelKey, name)))
        continue;
      const [only] = plan.models;
      const same =
        plan.models.length === 1 && only && only.providerId === call.provider ? only : undefined;
      const times = same && facts ? dearer(facts, same) : null;
      add(
        'model-not-planned',
        times !== null && times <= 1 ? 'check' : 'fix',
        at,
        {
          model: name,
          planned: [...new Set(plan.models.map((m) => m.displayName))].join(', '),
          ...(times === null ? {} : { times: Math.round(times * 10) / 10 }),
        },
        same && call.modelAt ? replaceModel(call.modelAt, same.modelKey) : undefined,
      );
    }
  }

  const answers = calls.filter((c) => c.sdk.kind === 'answer');
  const order: Record<Level, number> = { fix: 0, check: 1, tip: 2 };
  findings.sort(
    (a, b) => order[a.level] - order[b.level] || a.path.localeCompare(b.path) || a.line - b.line,
  );
  const has = (...rules: RuleId[]) => findings.some((f) => rules.includes(f.rule));
  const states: { [G in TwinGuard]: LimitCheck['state'] } = {
    maxAnswerTokens: has('no-answer-limit', 'answer-limit-over-plan')
      ? 'missing'
      : answers.every((c) => c.limit?.value !== undefined)
        ? 'built'
        : 'unseen',
    maxSteps: has('endless-loop', 'steps-over-plan') ? 'missing' : 'unseen',
    maxRedo: has('retries-over-plan')
      ? 'missing'
      : /max_?retries/i.test(everything)
        ? 'built'
        : 'unseen',
    dailyUses: limited ? 'built' : 'missing',
    monthlyCapUsd: SPEND.test(everything) ? 'built' : 'missing',
    cachePercent: has('changing-instructions', 'changing-tools') ? 'missing' : 'unseen',
    maxHistory: 'unseen',
  };
  return {
    files: code.sources.length + others.length,
    skipped,
    partly: code.sources.filter(garbled).map((s) => s.path),
    calls: calls.map((c) => ({
      path: c.source.path,
      line: c.source.lineOf(c.node.from),
      library: c.sdk.name,
      models: c.models,
      answerLimit: c.limit
        ? (c.limit.value ?? 'set')
        : c.settings && !c.settings.open
          ? 'none'
          : 'unseen',
    })),
    findings,
    limits:
      calls.length === 0
        ? []
        : (Object.keys(guards) as TwinGuard[]).flatMap((guard) => {
            const value = guards[guard];
            return value === undefined ? [] : [{ guard, value, state: states[guard] }];
          }),
    plan: plan?.title ?? null,
    lookedUp: catalogue !== null,
  };
}

/** A few places the parser skips over are normal in new TypeScript; many mean it lost its way. */
const garbled = (s: Source) => s.errors > 3 && s.errors * 50 > s.text.split('\n').length;

/** Lines of a file that is not code, for the search for keys. */
class PlainText {
  readonly path: string;
  readonly text: string;
  constructor(file: SourceFile) {
    this.path = file.path;
    this.text = file.text;
  }
  lineOf(offset: number) {
    return this.text.slice(0, offset).split('\n').length;
  }
  lineText(line: number) {
    return (this.text.split('\n')[line - 1] ?? '').trim();
  }
}

/** How many characters of fixed text an expression holds, joined pieces included. */
function longText(code: Code, spot: Spot): number {
  let total = 0;
  for (const n of walk(spot.node)) {
    if (/^(String|TemplateString|FormatString)$/.test(n.name)) total += n.to - n.from;
    else if (n.name === 'VariableName') {
      const at = code.resolve({ source: spot.source, node: n });
      if (/String$/.test(at.node.name)) total += at.node.to - at.node.from;
    }
  }
  return total;
}

/** What one use costs with this model, compared to the planned one, at the plan's token counts. */
function dearer(facts: ModelFacts, planned: PlanModel): number | null {
  if (!facts.inputPerM || !facts.outputPerM) return null;
  const cost = (input: string, output: string) =>
    planned.tokensIn * Number(input) + planned.tokensOut * Number(output);
  const before = cost(planned.inputPerM, planned.outputPerM);
  return before > 0 ? cost(facts.inputPerM, facts.outputPerM) / before : null;
}

// ── Fixes ───────────────────────────────────────────────────────────────────

const replace = ({ node }: Spot, text: string) => ({ from: node.from, to: node.to, text });

function replaceModel({ source, node }: Spot, modelKey: string) {
  const written = source.of(node);
  const quote = written.at(-1) ?? '"';
  const prefix = /^["'`]([\w.-]+\/)/.exec(written)?.[1] ?? '';
  return { from: node.from, to: node.to, text: `${quote}${prefix}${modelKey}${quote}` };
}

/** Adds the planned answer limit right after the model, in the call's own style. */
function addLimit(call: AiCall, tokens: number): Omit<Edit, 'path'> | null {
  const { sdk, settings, settingsSource: source } = call;
  // Another file's settings may serve other calls too, so only a person should change them.
  if (!settings || source !== call.source) return null;
  const model = sdk.model.map((key) => settings.get(key)).find(Boolean);
  if (!model) return null;
  const python = source.python;
  const dictionary = settings.node.name === 'DictionaryExpression';
  const assign = (key: string, value: string) =>
    dictionary ? `"${key}": ${value}` : python ? `${key}=${value}` : `${key}: ${value}`;
  const [outer, inner] = (
    sdk.limit.find((l) => python === /_/.test(l)) ??
    sdk.limit[0] ??
    ''
  ).split('.');
  if (!outer) return null;
  let text = assign(outer, String(tokens));
  if (inner) {
    const nested = settings.get(outer);
    if (nested) {
      const inside = entries({ source, node: nested });
      if (!inside || inside.open || nested.name === 'VariableName') return null;
      const start = children(inside.node)[0];
      if (!start) return null;
      const value =
        inside.node.name === 'DictionaryExpression'
          ? `"${inner}": ${tokens}`
          : python
            ? `${inner}=${tokens}`
            : ` ${inner}: ${tokens}`;
      const empty = children(inside.node).length <= 2;
      return {
        from: start.to,
        to: start.to,
        text: empty ? `${value} ` : `${value},${python ? ' ' : ''}`,
      };
    }
    text = python ? assign(outer, `{"${inner}": ${tokens}}`) : `${outer}: { ${inner}: ${tokens} }`;
  }
  // Keep one setting per line where the code does.
  const before = source.text.slice(0, model.from);
  const lineStart = before.lastIndexOf('\n') + 1;
  const indent = /^\s*/.exec(source.text.slice(lineStart))?.[0] ?? '';
  const alone = /^\s*["']?\w+["']?\s*[:=]\s*$/.test(before.slice(lineStart));
  return { from: model.to, to: model.to, text: alone ? `,\n${indent}${text}` : `, ${text}` };
}

/** The file with every certain fix made; a fix that would break the file is left out. */
export function applyEdits(file: SourceFile, findings: Finding[]): { text: string; fixed: number } {
  const edits = findings
    .flatMap((f) => (f.edit?.path === file.path ? [f.edit] : []))
    .sort((a, b) => b.from - a.from);
  let { text } = file;
  let fixed = 0;
  let last = Number.POSITIVE_INFINITY;
  let errors = new Source(file).errors;
  for (const edit of edits) {
    if (edit.to > last) continue;
    const next = text.slice(0, edit.from) + edit.text + text.slice(edit.to);
    const after = new Source({ path: file.path, text: next }).errors;
    if (after > errors) continue;
    text = next;
    errors = after;
    last = edit.from;
    fixed++;
  }
  return { text, fixed };
}
