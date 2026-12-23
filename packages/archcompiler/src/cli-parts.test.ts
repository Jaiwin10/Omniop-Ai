import { describe, expect, it } from 'vitest';
import { readArgs } from './args';
import { isLocalSettings, worthReading } from './files';
import { annotations, headline, plainReport } from './report';
import { readProject, review } from './rules';

const report = (files: Record<string, string>) =>
  review(readProject(Object.entries(files).map(([path, text]) => ({ path, text }))), {
    today: '2026-12-23',
    catalogue: {},
  });
const LOOP = `import OpenAI from 'openai';
while (true) await openai.responses.create({ model: 'x-1' });
openai.responses.create({ model: 'x-1' });`;

describe('the command line', () => {
  it('reads options and names the one it does not know', () => {
    expect(readArgs(['src', '--plan', 'p.json', '--fix', '--strict'])).toMatchObject({
      paths: ['src'],
      plan: 'p.json',
      fix: true,
      strict: true,
      json: false,
    });
    expect(readArgs(['--plan'])).toBe('--plan needs a value.');
    expect(readArgs(['--server', '--fix'])).toBe('--server needs a value.');
    expect(readArgs(['--loud'])).toContain('--loud is not an option');
  });

  it('reads code and settings, and stays out of what others wrote', () => {
    for (const path of ['src/a.ts', 'a.py', '.env', 'web/config.json', './x.mjs', 'infra/env.py']) {
      expect(worthReading(path), path).toBe(true);
    }
    for (const path of [
      'node_modules/a/b.js',
      'x/dist/a.js',
      'a.min.js',
      'a.d.ts',
      'photo.png',
      'omniop-check.mjs',
    ]) {
      expect(worthReading(path), path).toBe(false);
    }
    expect(isLocalSettings('web/.env.local')).toBe(true);
    expect(isLocalSettings('.env.example')).toBe(false);
  });
});

describe('the report as text', () => {
  it('tells each kind once, with every place', () => {
    const text = plainReport(report({ 'a.ts': LOOP }));
    expect(text).toMatch(/^2 AI calls in 1 file: 1 to fix, 2 to check\.\n/);
    expect(text.match(/Nothing limits the answer's length/g)).toHaveLength(1);
    expect(text).toContain('a.ts:2');
    expect(text).toContain('a.ts:3');
    expect(text).toContain('It is not a security review');
  });

  it('says plainly when there is nothing to say', () => {
    expect(headline(report({ 'a.py': 'print(1)' }))).toBe(
      'No AI calls that Omniop recognises in 1 file.',
    );
  });

  it('writes notes GitHub can place, without letting code break out of them', () => {
    const found = report({ 'a,b.ts': LOOP });
    const [first = ''] = annotations(found).split('\n');
    expect(first).toMatch(
      /^::error file=a%2Cb\.ts,line=2,title=This loop can call the AI without an end::/,
    );
    expect(annotations(found).split('\n')).toHaveLength(found.findings.length);
  });
});
