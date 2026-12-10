import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';

const run = promisify(execFile);

test('the staging smoke check passes against a running Omniop, and fails against nothing', async () => {
  const script = resolve(import.meta.dirname, '../../scripts/smoke.sh');
  const ok = await run(script, ['http://127.0.0.1:3000', 'http://127.0.0.1:4000']);
  expect(ok.stdout).toContain('Smoke check passed');
  const failed = await run(script, ['http://127.0.0.1:3999', 'http://127.0.0.1:4999']).catch(
    (error: { code: number; stdout: string }) => error,
  );
  expect((failed as { code: number }).code).not.toBe(0);
  expect((failed as { stdout: string }).stdout).toContain('FAILED');
});
