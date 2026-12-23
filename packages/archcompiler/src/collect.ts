import { compatibleProvider, FETCHERS, HOSTS, ownerOf, SDKS, type Sdk } from './sdks';
import {
  argList,
  type Code,
  callee,
  children,
  type Entries,
  entries,
  type FunctionEntry,
  isFunction,
  type Node,
  parts,
  positional,
  type Source,
  type Spot,
  walk,
} from './syntax';

export type AiCall = Spot & {
  sdk: Sdk;
  provider?: string;
  /** Every name the model can have; empty when it is set outside the code. */
  models: string[];
  /** The one place the model's name is written, when there is exactly one. */
  modelAt?: Spot;
  settings: Entries | null;
  settingsSource: Source;
  limit: { value?: number; at?: Spot } | null;
  system: Spot[];
  tools?: Spot;
};

/** Follows `config.maxOutputTokens` through nested settings. */
function setting(code: Code, spot: Spot, path: string): Spot | undefined {
  let at: Spot = spot;
  for (const key of path.split('.')) {
    const value = entries(code.resolve(at))?.get(key);
    if (!value) return undefined;
    at = { source: code.resolve(at).source, node: value };
  }
  return at;
}
const firstSetting = (code: Code, spot: Spot, paths: string[]) => {
  for (const path of paths) {
    const found = setting(code, spot, path);
    if (found) return found;
  }
  return undefined;
};

/** The object holding a call's settings: the call itself, or a variable passed to it. */
function settingsOf(code: Code, call: Spot): Spot {
  if (entries(call)?.get('model') || entries(call)?.get('modelId')) return call;
  const [first] = positional(call.node);
  if (!first || call.source.python) return call;
  const at = code.resolve({ source: call.source, node: first });
  return entries(at) ? at : call;
}

function modelOf(code: Code, value: Spot): { models: string[]; provider?: string; at?: Spot } {
  const at = code.resolve(value);
  // `openai('gpt-…')`, `google.chat('…')`: the model is inside the brackets.
  if (at.node.name === 'CallExpression') {
    const [inner] = positional(at.node);
    const provider = ownerOf(callee(at));
    const texts = code.texts(at);
    if (texts.length > 0) return { models: texts };
    return {
      ...(inner ? modelOf(code, { source: at.source, node: inner }) : { models: [] }),
      ...(provider ? { provider } : {}),
    };
  }
  const models = [...new Set(code.texts(at))].filter((m) => /^[\w@.:/-]{2,120}$/.test(m));
  return { models, ...(at.node.name === 'String' && models.length === 1 ? { at } : {}) };
}

/** The fixed instructions: their own setting, or messages from "system" or "developer". */
function systemOf(code: Code, settings: Spot, sdk: Sdk): Spot[] {
  const own = firstSetting(code, settings, sdk.system);
  const found = own ? [own] : [];
  const list = firstSetting(code, settings, sdk.messages);
  const messages = list && code.resolve(list);
  if (messages?.node.name === 'ArrayExpression') {
    for (const item of parts(messages.node)) {
      const at = code.resolve({ source: messages.source, node: item });
      const message = entries(at);
      const role = message?.get('role');
      const content = message?.get('content');
      if (role && content && /system|developer/.test(at.source.of(role))) {
        found.push({ source: at.source, node: content });
      }
    }
  }
  return found;
}

function describe(
  code: Code,
  call: Spot,
  sdk: Sdk,
  given?: Spot,
  provider?: string,
): AiCall | null {
  const settings = given ?? settingsOf(code, call);
  const named = firstSetting(code, settings, sdk.model);
  const [first] = positional(call.node);
  const value =
    named ?? (sdk.modelFirst && first ? { source: call.source, node: first } : undefined);
  const list = entries(settings);
  // `messages.create` also sends text messages: without a model, only a file about AI counts.
  if (!value && !sdk.setup) {
    const known = [...call.source.modules].some((m) => ownerOf(m));
    if (!known || (list && !list.open)) return null;
  }
  const model: ReturnType<typeof modelOf> = value ? modelOf(code, value) : { models: [] };
  const limitAt = firstSetting(code, settings, sdk.limit);
  const limit = limitAt && code.number(limitAt);
  const owner =
    provider ??
    sdk.provider ??
    model.provider ??
    (sdk.id.startsWith('openai') || sdk.kind === 'embedding'
      ? compatibleProvider(call.source)
      : (ownerOf(callee(call)) ??
        (model.models[0]?.includes('/') ? ownerOf(model.models[0]) : undefined)));
  const tools = firstSetting(code, settings, sdk.tools);
  return {
    ...call,
    sdk,
    ...(owner ? { provider: owner } : {}),
    models: model.models,
    ...(model.at ? { modelAt: model.at } : {}),
    settings: list,
    settingsSource: settings.source,
    limit: limitAt ? (limit ? { value: limit.value, at: limit.at } : {}) : null,
    system: systemOf(code, settings, sdk),
    ...(tools ? { tools } : {}),
  };
}

/** A provider called by its web address: `fetch('https://api.openai.com/…', { body: … })`. */
function byAddress(code: Code, call: Spot): AiCall | null {
  if (!FETCHERS.test(callee(call))) return null;
  const [first] = positional(call.node);
  const where = first && code.resolve({ source: call.source, node: first });
  if (!where) return null;
  const address = where.source.of(where.node);
  const host = HOSTS.find((h) => address.includes(h.host));
  const sdk = SDKS.find((s) => s.id === host?.sdk);
  if (!host || !sdk) return null;
  // The body is the first object that names a model, wherever it is wrapped.
  let body: Spot | undefined;
  for (const node of walk(argList(call.node) ?? call.node)) {
    const at = code.resolve({ source: call.source, node });
    if (/^(Object|Dictionary)Expression$/.test(at.node.name) && entries(at)?.get('model')) {
      body = at;
      break;
    }
  }
  const inAddress = /models\/([\w.-]+):/.exec(address)?.[1];
  const found = describe(code, call, { ...sdk, setup: true }, body ?? call, host.provider);
  if (!found) return null;
  return {
    ...found,
    sdk,
    models: found.models.length > 0 ? found.models : inAddress ? [inAddress] : [],
    // Without a readable body nothing can be said about its settings.
    settings: body ? found.settings : null,
  };
}

export function findCalls(code: Code): AiCall[] {
  const found: AiCall[] = [];
  for (const source of code.sources) {
    for (const node of source.calls) {
      const call = { source, node };
      const name = callee(call);
      const sdk = SDKS.find(
        (s) => s.call.test(name) && (!s.needs || [...source.modules].some((m) => s.needs?.test(m))),
      );
      const ai = sdk ? describe(code, call, sdk) : byAddress(code, call);
      if (ai) found.push(ai);
    }
  }
  return found;
}

export const inside = (outer: Node, inner: Node) =>
  inner.from >= outer.from && inner.to <= outer.to;

/** The functions around a place in the code, innermost last. */
const around = ({ source, node }: Spot) => source.functions.filter((f) => inside(f.node, node));

/** The functions that end in an AI call, however many functions of this project are in between. */
export function reachesAi(code: Code, calls: AiCall[]): Set<FunctionEntry> {
  const callers = new Map<FunctionEntry, Spot[]>();
  for (const link of code.links) {
    callers.set(link.target, [...(callers.get(link.target) ?? []), link]);
  }
  const reaching = new Set<FunctionEntry>();
  const waiting = calls.filter((c) => !c.sdk.setup).flatMap(around);
  for (let f = waiting.pop(); f; f = waiting.pop()) {
    if (reaching.has(f)) continue;
    reaching.add(f);
    for (const caller of callers.get(f) ?? []) waiting.push(...around(caller));
  }
  return reaching;
}

/** Every place an AI answer is asked for: the calls themselves and calls to functions that make one. */
export const askingSpots = (code: Code, calls: AiCall[], reaching: Set<FunctionEntry>): Spot[] => [
  ...calls.filter((c) => !c.sdk.setup),
  ...code.links.filter((link) => reaching.has(link.target)),
];

const COUNTS = /[<>]=?/;
const compares = (node: Node, source: Source) =>
  [...walk(node)].some((n) => n.name === 'CompareOp' && COUNTS.test(source.of(n)));

/** Whether a loop has any exit that counts, such as `if (steps > 5) break`. */
function counts(loop: Node, source: Source): boolean {
  const condition = children(loop).find(
    (c) => !['while', 'do', 'Body', 'Block', ':', 'Comment'].includes(c.name),
  );
  const conditions = loop.name === 'DoStatement' ? loop.getChildren('ParenthesizedExpression') : [];
  if ([condition, ...conditions].some((c) => c && compares(c, source))) return true;
  return [...walk(loop)].some(
    (n) =>
      n.name === 'IfStatement' &&
      children(n).some(
        (c) =>
          c.name !== 'Block' &&
          c.name !== 'Body' &&
          !c.name.endsWith('Statement') &&
          compares(c, source),
      ) &&
      [...walk(n)].some((x) =>
        ['BreakStatement', 'ReturnStatement', 'ThrowStatement', 'RaiseStatement'].includes(x.name),
      ),
  );
}

export type Loop = { node: Node; kind: 'endless' | 'each' };

/** The loop around an AI call, if it has no counted end or goes through a list. */
export function loopAround({ source, node }: Spot): Loop | null {
  for (let p = node.parent, from = node; p; from = p, p = p.parent) {
    if (p.name === 'WhileStatement' || p.name === 'DoStatement') {
      return counts(p, source) ? null : { node: p, kind: 'endless' };
    }
    if (p.name === 'ForStatement') {
      const spec = children(p).find((c) => /^For(In|Of)?Spec$/.test(c.name));
      if (spec?.name === 'ForSpec') {
        if (/^\(\s*;\s*;\s*\)$/.test(source.of(spec))) {
          return counts(p, source) ? null : { node: p, kind: 'endless' };
        }
        return null;
      }
      const head = source.of(p).split('\n')[0] ?? '';
      // `for attempt in range(3)` counts; `for item in items` goes through a list.
      return /\brange\(/.test(head) ? null : { node: p, kind: 'each' };
    }
    if (/Comprehension/.test(p.name)) return { node: p, kind: 'each' };
    if (isFunction(p)) {
      const call = p.parent?.parent;
      if (p.parent?.name === 'ArgList' && call?.name === 'CallExpression') {
        if (/\.(map|forEach|flatMap)$/.test(callee({ source, node: call }))) {
          return { node: call, kind: 'each' };
        }
      }
      return null;
    }
    void from;
  }
  return null;
}

export type Endpoint = Spot & { name: string };

const METHODS = /^(GET|POST|PUT|PATCH|DELETE)$/;
const ROUTER =
  /^(app|router|server|api|fastify|hono|routes?|r|bp|blueprint)\.(get|post|put|patch|delete|all)$/i;

/** The addresses other people can call: route files, router calls, decorators and server actions. */
export function endpoints(source: Source): Endpoint[] {
  const found: Endpoint[] = [];
  const isRoute = /(^|\/)route\.[cm]?[jt]sx?$/.test(source.path);
  const isApiFile = /(^|\/)api\/.+\.[cm]?[jt]sx?$/.test(source.path) && !isRoute;
  const isActions = /^\s*(['"])use server\1/.test(source.text);
  for (const node of children(source.root)) {
    if (node.name === 'ExportDeclaration') {
      const entry = source.functions.find((f) => inside(node, f.node));
      const byDefault = /^export\s+default\b/.test(source.of(node));
      if (isRoute && entry && METHODS.test(entry.name)) {
        found.push({ source, node: entry.node, name: entry.name });
      } else if (isApiFile && byDefault) {
        found.push({ source, node, name: 'handler' });
      } else if (isActions && entry) {
        found.push({ source, node: entry.node, name: entry.name });
      }
    }
  }
  if (source.python) {
    for (const node of walk(source.root)) {
      if (node.name !== 'DecoratedStatement') continue;
      const route = node
        .getChildren('Decorator')
        .map((d) =>
          /^@[\w.]+\.(?:get|post|put|patch|delete|route|api_route)\(\s*["']([^"']*)/.exec(
            source.of(d),
          ),
        )
        .find(Boolean);
      if (route) found.push({ source, node, name: route[1] ?? '' });
    }
    return found;
  }
  for (const node of source.calls) {
    if (!ROUTER.test(callee({ source, node }))) continue;
    const [address, ...rest] = positional(node);
    if (address?.name === 'String' && rest.length > 0) {
      found.push({ source, node, name: source.of(address).slice(1, -1) });
    }
  }
  return found;
}
