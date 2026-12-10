import { createLogger } from '@omniop/observability';
import type { IngestOutcome } from '@omniop/registry';
import { describe, expect, it, vi } from 'vitest';
import { handleRegistryIngest } from './registry';

const quiet = () => {
  const lines: string[] = [];
  return {
    lines,
    logger: createLogger({
      name: 'worker',
      level: 'trace',
      destination: { write: (l: string) => void lines.push(l) },
    }),
  };
};
const succeeded = {
  status: 'succeeded',
  sourceId: 'models-dev',
  summary: { runId: 'r', offerings: 1, observations: 1, unchanged: 0, disputes: 0 },
} as unknown as IngestOutcome;
const failed = {
  status: 'failed',
  sourceId: 'litellm',
  reason: 'http_500',
} as unknown as IngestOutcome;

describe('registry ingest job', () => {
  it('re-checks watched options after new catalog data, logging counts only', async () => {
    const { lines, logger } = quiet();
    const afterIngest = vi.fn(async () => ({ checked: 2, raised: 1, resolved: 0 }));
    await handleRegistryIngest({ ingest: async () => [succeeded, failed], afterIngest, logger });
    expect(afterIngest).toHaveBeenCalledOnce();
    expect(lines.join('\n')).toMatch(/"checked":2.*"raised":1/);
  });

  it('skips the re-check when no source brought new data', async () => {
    const { logger } = quiet();
    const afterIngest = vi.fn(async () => ({ checked: 0, raised: 0, resolved: 0 }));
    await handleRegistryIngest({ ingest: async () => [failed], afterIngest, logger });
    expect(afterIngest).not.toHaveBeenCalled();
  });
});
