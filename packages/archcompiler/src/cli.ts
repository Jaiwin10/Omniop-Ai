import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { FIND_MODELS_MAX, FoundModels } from '@omniop/contracts';
import { HELP, readArgs } from './args';
import { isLocalSettings, LIMITS, worthReading } from './files';
import { brief } from './messages';
import { readPlan } from './plan';
import { annotations, headline, plainReport } from './report';
import { applyEdits, type Catalogue, modelNames, readProject, review } from './rules';
import type { SourceFile } from './syntax';

const PLAN_FILE = 'omniop-decision.json';
/** Filled in by the Omniop that serves this file. */
const SERVER = '__OMNIOP_SERVER__';

/** What Git would share, or everything on disk where there is no Git. */
function list(root: string): { paths: string[]; git: boolean } {
  try {
    const out = execFileSync('git', ['-C', root, 'ls-files', '-coz', '--exclude-standard'], {
      encoding: 'utf8',
      maxBuffer: 64_000_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return {
      paths: out
        .split('\0')
        .filter(Boolean)
        .map((p) => join(root, p)),
      git: true,
    };
  } catch {
    const found: string[] = [];
    const visit = (folder: string) => {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
          if (worthReading(`${entry.name}/x.py`)) visit(path);
        } else if (entry.isFile()) found.push(path);
      }
    };
    visit(root);
    return { paths: found, git: false };
  }
}

function collect(paths: string[]): { files: SourceFile[]; skipped: string[] } {
  const files = new Map<string, SourceFile>();
  const skipped: string[] = [];
  for (const given of paths) {
    const root = resolve(given);
    const folder = statSync(root).isDirectory();
    const { paths: all, git } = folder ? list(root) : { paths: [root], git: true };
    for (const path of all) {
      const name = relative(process.cwd(), path).replace(/\\/g, '/');
      if (files.has(name) || (folder && !worthReading(name))) continue;
      // Without Git there is no telling whether a settings file is shared.
      if (!git && isLocalSettings(name)) continue;
      const info = statSync(path, { throwIfNoEntry: false });
      if (!info?.isFile()) continue;
      if (info.size > LIMITS.bytes || files.size >= LIMITS.files) skipped.push(name);
      else files.set(name, { path: name, text: readFileSync(path, 'utf8') });
    }
  }
  return { files: [...files.values()], skipped };
}

/** Looks names up in the public catalogue. Only the names are sent; `null` when it cannot be asked. */
async function lookUp(server: string, names: string[]): Promise<Catalogue | null> {
  const found: Catalogue = {};
  for (let i = 0; i < names.length; i += FIND_MODELS_MAX) {
    const query = new URLSearchParams(
      names.slice(i, i + FIND_MODELS_MAX).map((n): [string, string] => ['name', n]),
    );
    try {
      const response = await fetch(`${server}/api/v1/models/find?${query}`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return null;
      Object.assign(found, FoundModels.parse(await response.json()).models);
    } catch {
      return null;
    }
  }
  return found;
}

async function main(): Promise<number> {
  const args = readArgs(process.argv.slice(2));
  if (typeof args === 'string') {
    process.stderr.write(`${args}\n`);
    return 2;
  }
  if (args.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const paths = args.paths.length > 0 ? args.paths : ['.'];
  const missing = [...paths, ...(args.plan ? [args.plan] : [])].find((p) => !existsSync(p));
  if (missing) {
    process.stderr.write(`${missing} does not exist.\n`);
    return 2;
  }
  const planFile = args.plan ?? (existsSync(PLAN_FILE) ? PLAN_FILE : undefined);
  const plan = planFile ? readPlan(readFileSync(planFile, 'utf8')) : null;
  if (planFile && !plan) {
    process.stderr.write(`${planFile} is not an Omniop plan.\n`);
    return 2;
  }
  const today = new Date().toISOString().slice(0, 10);
  let { files, skipped } = collect(paths);
  let project = readProject(files, skipped);
  const names = modelNames(project);
  const server = args.server ?? (SERVER.startsWith('http') ? SERVER : undefined);
  const catalogue =
    args.offline || !server
      ? null
      : names.length > 0
        ? await lookUp(server.replace(/\/$/, ''), names)
        : {};
  let report = review(project, { plan, catalogue, today });

  if (args.fix) {
    let changed = 0;
    files = files.map((file) => {
      const { text, fixed } = applyEdits(file, report.findings);
      if (fixed === 0) return file;
      writeFileSync(file.path, text);
      changed += fixed;
      return { path: file.path, text };
    });
    process.stderr.write(
      `Made ${changed} ${changed === 1 ? 'change' : 'changes'}. Look at them before you commit.\n\n`,
    );
    project = readProject(files, skipped);
    report = review(project, { plan, catalogue, today });
  }

  if (args.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else if (args.brief) process.stdout.write(brief(report));
  else if (process.env.GITHUB_ACTIONS === 'true') {
    process.stdout.write(`${annotations(report)}\n${headline(report)}\n`);
  } else process.stdout.write(plainReport(report));

  const failing = report.findings.some(
    (f) => f.level === 'fix' || (args.strict && f.level === 'check'),
  );
  return failing ? 1 : 0;
}

process.exitCode = await main();
