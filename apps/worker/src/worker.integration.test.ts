import { createLogger } from '@omniop/observability';
import { describe, expect, it } from 'vitest';
import { HEARTBEAT_QUEUE } from './jobs/heartbeat';
import { startWorker } from './worker';

const databaseUrl = process.env.DATABASE_URL;
const logger = createLogger({ name: 'worker-test', level: 'silent' });

describe.skipIf(!databaseUrl)('worker against PostgreSQL (requires DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  const options = { databaseUrl: url, logger, heartbeatCron: '*/5 * * * *' };

  it('processes a heartbeat job', async () => {
    const worker = await startWorker(options);
    try {
      const id = await worker.boss.send(HEARTBEAT_QUEUE, {});
      expect(id).toBeTruthy();
      const deadline = Date.now() + 10_000;
      let state: string | undefined;
      while (Date.now() < deadline) {
        state = (await worker.boss.getJobById(HEARTBEAT_QUEUE, id ?? ''))?.state;
        if (state === 'completed') break;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      expect(state).toBe('completed');
    } finally {
      await worker.stop();
    }
  });

  it('starting twice is safe', async () => {
    const first = await startWorker(options);
    const second = await startWorker(options);
    try {
      expect(await first.boss.getSchedules(HEARTBEAT_QUEUE)).toHaveLength(1);
    } finally {
      await Promise.all([first.stop(), second.stop()]);
    }
  });
});
