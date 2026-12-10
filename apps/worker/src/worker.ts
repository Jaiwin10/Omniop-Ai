import type { Logger } from '@omniop/observability';
import type { IngestOutcome } from '@omniop/registry';
import { PgBoss } from 'pg-boss';
import { HEARTBEAT_QUEUE, handleHeartbeat } from './jobs/heartbeat';
import { handleRegistryIngest, REGISTRY_QUEUE } from './jobs/registry';

export type WorkerDeps = {
  databaseUrl: string;
  logger: Logger;
  heartbeatCron: string;
  /** When the registry sources are ingested (cron, UTC). */
  registryCron: string;
  /** One ingestion of every registry source; injected so tests never fetch the internet. */
  ingest: () => Promise<IngestOutcome[]>;
  /** Re-checks watched options after an ingestion (Stack Watch). */
  afterIngest?: () => Promise<{ checked: number; raised: number; resolved: number }>;
};

export type WorkerHandle = {
  boss: PgBoss;
  /** Graceful: waits for active jobs, then closes the queue's database pool. Idempotent. */
  stop(): Promise<void>;
};

/**
 * Starts pg-boss on the application database (schema `pgboss`), declares queues and schedules,
 * and registers handlers. Safe to run as several instances: queue creation and schedules are
 * idempotent, and pg-boss hands each job to exactly one worker.
 */
export async function startWorker(deps: WorkerDeps): Promise<WorkerHandle> {
  const boss = new PgBoss(deps.databaseUrl);
  boss.on('error', (error) => deps.logger.error({ err: error }, 'queue error'));
  await boss.start();

  await boss.createQueue(HEARTBEAT_QUEUE);
  await boss.schedule(HEARTBEAT_QUEUE, deps.heartbeatCron);
  await boss.work(HEARTBEAT_QUEUE, async (jobs) => {
    for (const job of jobs) {
      const result = await handleHeartbeat({ now: () => new Date() });
      deps.logger.debug({ jobId: job.id, ...result }, 'heartbeat processed');
    }
  });

  await boss.createQueue(REGISTRY_QUEUE);
  await boss.schedule(REGISTRY_QUEUE, deps.registryCron);
  // One at a time: two overlapping ingestions would race on the same observations.
  await boss.work(REGISTRY_QUEUE, { batchSize: 1 }, async () => {
    await handleRegistryIngest({
      ingest: deps.ingest,
      ...(deps.afterIngest ? { afterIngest: deps.afterIngest } : {}),
      logger: deps.logger,
    });
  });

  deps.logger.info({ queues: [HEARTBEAT_QUEUE, REGISTRY_QUEUE] }, 'worker started');

  let stopped = false;
  return {
    boss,
    async stop() {
      if (stopped) return;
      stopped = true;
      await boss.stop({ graceful: true });
      deps.logger.info('worker stopped');
    },
  };
}
