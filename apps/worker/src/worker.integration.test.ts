import { createLogger } from '@omniop/observability';
import { describe, expect, it } from 'vitest';
import { HEARTBEAT_QUEUE } from './jobs/heartbeat';
import { REGISTRY_QUEUE } from './jobs/registry';
import { startWorker } from './worker';

const databaseUrl = process.env.DATABASE_URL;
const logger = createLogger({ name: 'worker-test', level: 'silent' });

describe.skipIf(!databaseUrl)('worker against PostgreSQL (requires DATABASE_URL)', () => {
  const url = databaseUrl ?? '';
  let ingestions = 0;
  const options = {
    databaseUrl: url,
    logger,
    heartbeatCron: '*/5 * * * *',
    registryCron: '17 3 * * *',
    // Real ingestion fetches the internet; here it only counts that the job ran.
    ingest: async () => {
      ingestions += 1;
      return [];
    },
  };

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

  it('schedules the daily registry ingestion and runs it when asked', async () => {
    const worker = await startWorker(options);
    try {
      const schedules = await worker.boss.getSchedules(REGISTRY_QUEUE);
      expect(schedules.map((schedule) => schedule.cron)).toEqual(['17 3 * * *']);
      const before = ingestions;
      const id = await worker.boss.send(REGISTRY_QUEUE, {});
      const deadline = Date.now() + 10_000;
      while (Date.now() < deadline && ingestions === before) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      expect(id).toBeTruthy();
      expect(ingestions).toBe(before + 1);
    } finally {
      await worker.stop();
    }
  });
});
