import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * Seeds the registry from the committed fixture excerpts (real data, retrieved 2026-12-02), so
 * the admin registry page has runs and a real disagreement to resolve. Starts from empty
 * registry tables so every run sees the same disputes; that step refuses non-*_test databases.
 */
export default function globalSetup() {
  const fixtures = resolve(import.meta.dirname, '../../packages/registry/fixtures');
  const run = (args: string[]) => execFileSync('pnpm', args, { stdio: 'inherit' });
  run(['--filter', '@omniop/db', 'reset-registry:test']);
  run([
    'registry:ingest',
    '--file',
    `models-dev=${resolve(fixtures, 'models-dev.json')}`,
    '--file',
    `litellm=${resolve(fixtures, 'litellm.json')}`,
  ]);
}
