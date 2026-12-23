import type { SyntaxNode, Tree } from '@lezer/common';
import { parser as javascript } from '@lezer/javascript';
import { parser as python } from '@lezer/python';

export type SourceFile = { path: string; text: string };
export type Node = SyntaxNode;
/** A place in the code: which file, and which piece of its syntax tree. */
export type Spot = { source: Source; node: Node };

const typescript = javascript.configure({ dialect: 'ts' });
const typescriptJsx = javascript.configure({ dialect: 'ts jsx' });
const jsx = javascript.configure({ dialect: 'jsx' });

export const isPython = (path: string) => /\.pyw?$/i.test(path);
export const isCode = (path: string) => /\.(pyw?|[cm]?[jt]sx?)$/i.test(path);

function parse({ path, text }: SourceFile): Tree {
  if (isPython(path)) return python.parse(text);
  if (/\.tsx$/i.test(path)) return typescriptJsx.parse(text);
  if (/\.[cm]?ts$/i.test(path)) return typescript.parse(text);
  return jsx.parse(text);
}

export function children(node: Node): Node[] {
  const out: Node[] = [];
  for (let c = node.firstChild; c; c = c.nextSibling) out.push(c);
  return out;
}

const PUNCTUATION = new Set(['(', ')', '[', ']', '{', '}', ',', ':', ';', '.', 'Comment']);
/** The children that carry meaning, without brackets and commas. */
export const parts = (node: Node) =>
  children(node).filter((c) => !PUNCTUATION.has(c.name) && !c.name.endsWith('Comment'));

/** Every node below this one, itself included, in the order written. */
export function* walk(node: Node, enter: (node: Node) => boolean = () => true): Generator<Node> {
  const waiting = [node];
  for (let next = waiting.pop(); next; next = waiting.pop()) {
    yield next;
    if (next !== node && !enter(next)) continue;
    const below = children(next);
    for (let i = below.length - 1; i >= 0; i--) {
      const child = below[i];
      if (child) waiting.push(child);
    }
  }
}

const FUNCTIONS = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunction',
  'MethodDeclaration',
  'FunctionDefinition',
  'LambdaExpression',
]);
export const isFunction = (node: Node) => FUNCTIONS.has(node.name);

export type FunctionEntry = Spot & { name: string };

/** One parsed file, with what its names stand for. */
export class Source {
  readonly path: string;
  readonly text: string;
  readonly python: boolean;
  readonly root: Node;
  /** Parts the parser could not make sense of. */
  readonly errors: number;
  /** Name → the expressions it is given. More than one means its value is not certain. */
  readonly values = new Map<string, Node[]>();
  readonly functions: FunctionEntry[] = [];
  private readonly firstFunction = new Map<string, FunctionEntry>();
  /** Names this file brings in from elsewhere, and the modules they come from. */
  readonly imported = new Set<string>();
  readonly modules = new Set<string>();
  readonly calls: Node[] = [];
  private readonly lineStarts: number[] = [0];

  constructor(file: SourceFile) {
    this.path = file.path;
    this.text = file.text;
    this.python = isPython(file.path);
    this.root = parse(file).topNode;
    for (let i = file.text.indexOf('\n'); i >= 0; i = file.text.indexOf('\n', i + 1)) {
      this.lineStarts.push(i + 1);
    }
    let errors = 0;
    for (const node of walk(this.root)) {
      if (node.type.isError) errors++;
      this.index(node);
    }
    this.errors = errors;
    for (const f of this.functions) {
      if (!this.firstFunction.has(f.name)) this.firstFunction.set(f.name, f);
    }
  }

  functionNamed(name: string): FunctionEntry | undefined {
    return this.firstFunction.get(name);
  }

  of(node: Node): string {
    return this.text.slice(node.from, node.to);
  }

  lineOf(offset: number): number {
    let low = 0;
    let high = this.lineStarts.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if ((this.lineStarts[middle] ?? 0) <= offset) low = middle;
      else high = middle - 1;
    }
    return low + 1;
  }

  lineText(line: number): string {
    const from = this.lineStarts[line - 1] ?? 0;
    const to = this.lineStarts[line] ?? this.text.length + 1;
    return this.text.slice(from, to - 1).trim();
  }

  private give(name: string, value: Node) {
    this.values.set(name, [...(this.values.get(name) ?? []), value]);
  }

  private index(node: Node) {
    switch (node.name) {
      case 'CallExpression':
      case 'NewExpression':
        this.calls.push(node);
        break;
      case 'VariableDeclaration': {
        // `const a = 1, { b, c } = d`: each pattern belongs to the value after its equals sign.
        let names: string[] = [];
        let equals = false;
        for (const c of children(node)) {
          if (c.name === 'VariableDefinition') names = [this.of(c)];
          else if (c.name === 'ObjectPattern' || c.name === 'ArrayPattern') {
            names = [...walk(c)]
              .filter((n) => n.name === 'VariableDefinition' || n.name === 'PropertyName')
              .map((n) => this.of(n));
          } else if (c.name === 'Equals') equals = true;
          else if (c.name === ',') {
            names = [];
            equals = false;
          } else if (equals && c.name !== ';') {
            for (const name of names) this.give(name, c);
            if (isFunction(c) && names[0]) {
              this.functions.push({ source: this, node: c, name: names[0] });
            }
            equals = false;
          }
        }
        break;
      }
      case 'AssignStatement': {
        const [target, ...rest] = children(node);
        const value = rest.at(-1);
        if (target?.name === 'VariableName' && value && rest[0]?.name !== 'UpdateOp') {
          this.give(this.of(target), value);
        }
        break;
      }
      case 'AssignmentExpression': {
        const [target, , value] = children(node);
        if (target?.name === 'VariableName' && value) this.give(this.of(target), value);
        break;
      }
      case 'FunctionDeclaration':
      case 'MethodDeclaration':
      case 'FunctionDefinition': {
        const name = children(node).find((c) =>
          ['VariableDefinition', 'PropertyDefinition', 'VariableName'].includes(c.name),
        );
        if (name) this.functions.push({ source: this, node, name: this.of(name) });
        break;
      }
      case 'ImportDeclaration':
      case 'ImportStatement': {
        for (const n of walk(node)) {
          if (n.name === 'VariableDefinition' || n.name === 'VariableName') {
            this.imported.add(this.of(n));
            if (this.python) this.modules.add(this.of(n));
          }
          if (n.name === 'String') this.modules.add(this.of(n).slice(1, -1));
        }
        break;
      }
    }
  }
}

/** `client.chat.completions.create` for the thing being called, without spaces or `?.`. */
export function callee({ source, node }: Spot): string {
  const target =
    node.name === 'NewExpression' ? node.getChild('new')?.nextSibling : node.firstChild;
  return target ? source.of(target).replace(/\s+/g, '').replace(/\?\./g, '.') : '';
}

export const argList = (node: Node) => node.getChild('ArgList');

/** Values passed by position. */
export function positional(call: Node): Node[] {
  const list = argList(call);
  if (!list) return [];
  return parts(list).filter(
    (c) =>
      c.nextSibling?.name !== 'AssignOp' &&
      c.prevSibling?.name !== 'AssignOp' &&
      c.name !== 'AssignOp',
  );
}

const unquote = (raw: string) =>
  raw
    .replace(/^[a-zA-Z]{0,2}("""|'''|["'`])/, '')
    .replace(/("""|'''|["'`])$/, '')
    .replace(/\\n/g, '\n');

export type Entries = {
  get(key: string): Node | undefined;
  /** Something is spread in or passed on, so what is not seen may still be there. */
  open: boolean;
  /** Where the list of entries can be extended. */
  node: Node;
};

/** The named values of an object, a dictionary, or a call's named arguments. */
export function entries({ source, node }: Spot): Entries | null {
  const found = new Map<string, Node>();
  let open = false;
  const result = (n: Node): Entries => ({ get: (key) => found.get(key), open, node: n });

  if (node.name === 'ObjectExpression') {
    for (const property of node.getChildren('Property')) {
      const [key, ...rest] = parts(property);
      if (!key) continue;
      if (key.name === 'Spread') open = true;
      else found.set(unquote(source.of(key)), rest.at(-1) ?? key);
    }
    return result(node);
  }
  if (node.name === 'DictionaryExpression') {
    const all = children(node);
    if (all.some((c) => c.name === '**')) open = true;
    all.forEach((c, i) => {
      const key = all[i - 1];
      const value = all[i + 1];
      if (c.name === ':' && key && value) found.set(unquote(source.of(key)), value);
    });
    return result(node);
  }
  if (node.name === 'CallExpression' || node.name === 'NewExpression') {
    const list = argList(node);
    if (!list) return null;
    if (!source.python) {
      const object = parts(list).find((c) => c.name === 'ObjectExpression');
      return object ? entries({ source, node: object }) : null;
    }
    const all = children(list);
    if (all.some((c) => c.name === '**')) open = true;
    all.forEach((c, i) => {
      const key = all[i - 1];
      const value = all[i + 1];
      if (c.name === 'AssignOp' && key && value) found.set(source.of(key), value);
    });
    return result(list);
  }
  return null;
}

/** All files together: follows a name to what it stands for, across files when it is imported. */
export class Code {
  readonly sources: Source[];
  private readonly byName = new Map<string, Spot[]>();
  private readonly functionsByName = new Map<string, FunctionEntry[]>();

  constructor(sources: Source[]) {
    this.sources = sources;
    for (const source of sources) {
      for (const f of source.functions) {
        this.functionsByName.set(f.name, [...(this.functionsByName.get(f.name) ?? []), f]);
      }
      for (const [name, nodes] of source.values) {
        const [node] = nodes;
        // Only constants written once can be trusted to be the thing another file imports.
        if (node && nodes.length === 1 && node.parent?.parent && isTopLevel(node)) {
          this.byName.set(name, [...(this.byName.get(name) ?? []), { source, node }]);
        }
      }
    }
  }

  /** What an expression stands for: itself, or the value behind a name or `NAMES.one`. */
  resolve(spot: Spot, depth = 0): Spot {
    const { source, node } = spot;
    if (depth > 6) return spot;
    if (node.name === 'ParenthesizedExpression' || node.name === 'AwaitExpression') {
      const inner = parts(node).at(-1);
      return inner ? this.resolve({ source, node: inner }, depth + 1) : spot;
    }
    // `value as const`, `value satisfies Type`
    if (
      /^(As|Satisfies|TS)/.test(node.name) ||
      (node.name === 'BinaryExpression' && node.getChild('as'))
    ) {
      return node.firstChild ? this.resolve({ source, node: node.firstChild }, depth + 1) : spot;
    }
    if (node.name === 'VariableName' || node.name === 'PropertyDefinition') {
      const name = source.of(node);
      const own = source.values.get(name);
      if (own?.length === 1 && own[0] && own[0].from !== node.from) {
        return this.resolve({ source, node: own[0] }, depth + 1);
      }
      if (!own && source.imported.has(name)) {
        const elsewhere = this.byName.get(name);
        if (elsewhere?.length === 1 && elsewhere[0]) return this.resolve(elsewhere[0], depth + 1);
      }
      return spot;
    }
    if (node.name === 'MemberExpression' && node.firstChild) {
      const key = node.lastChild;
      const object = this.resolve({ source, node: node.firstChild }, depth + 1);
      const member = key && entries(object)?.get(source.of(key));
      return member ? this.resolve({ source: object.source, node: member }, depth + 1) : spot;
    }
    return spot;
  }

  /** The texts an expression can be: a literal, a default after `??`, or either side of a choice. */
  texts(spot: Spot, depth = 0): string[] {
    if (depth > 4) return [];
    const { source, node } = this.resolve(spot);
    const next = (n: Node | null | undefined) =>
      n ? this.texts({ source, node: n }, depth + 1) : [];
    if (node.name === 'String') return [unquote(source.of(node))];
    if (node.name === 'TemplateString' && !node.getChild('Interpolation')) {
      return [unquote(source.of(node))];
    }
    if (
      (node.name === 'BinaryExpression' && node.getChild('LogicOp')) ||
      (node.name === 'BinaryExpression' && node.getChild('or'))
    ) {
      return [...next(node.firstChild), ...next(node.lastChild)];
    }
    if (node.name === 'ConditionalExpression') {
      const [a, b, c] = parts(node).filter((n) => !['if', 'else', 'LogicOp'].includes(n.name));
      // JavaScript puts the condition first, Python puts it in the middle.
      return source.python ? [...next(a), ...next(c)] : [...next(b), ...next(c)];
    }
    if (
      node.name === 'CallExpression' &&
      /(^|\.)(getenv|environ\.get)$/.test(callee({ source, node }))
    ) {
      return next(positional(node)[1]);
    }
    return [];
  }

  number(spot: Spot): { value: number; at: Spot } | null {
    const at = this.resolve(spot);
    if (at.node.name !== 'Number') return null;
    const value = Number(at.source.of(at.node).replace(/_/g, ''));
    return Number.isFinite(value) ? { value, at } : null;
  }

  /** The function a call goes to: in the same file, or in another one when the name is imported. */
  functionOf(source: Source, name: string): FunctionEntry | undefined {
    const last = name.split('.').at(-1) ?? name;
    const own = source.functionNamed(last);
    if (own) return own;
    if (!source.imported.has(name.split('.')[0] ?? name)) return undefined;
    const elsewhere = this.functionsByName.get(last);
    return elsewhere?.length === 1 ? elsewhere[0] : undefined;
  }

  /** Every call that goes to a function of this project, worked out once. */
  get links(): Link[] {
    this.found ??= this.sources.flatMap((source) =>
      source.calls.flatMap((node) => {
        const target = this.functionOf(source, callee({ source, node }));
        return target ? [{ source, node, target }] : [];
      }),
    );
    return this.found;
  }
  private found: Link[] | undefined;
}

export type Link = Spot & { target: FunctionEntry };

function isTopLevel(node: Node): boolean {
  for (let p = node.parent; p; p = p.parent) if (isFunction(p)) return false;
  return true;
}
