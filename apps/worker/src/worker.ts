import type { Logger } from '@omniop/observability';
import { PgBoss } from 'pg-boss';
import { HEARTBEAT_QUEUE, handleHeartbeat } from './jobs/heartbeat';

export type WorkerDeps = {
  databaseUrl: string;
  logger: Logger;
  heartbeatCron: string;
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

  deps.logger.info({ queues: [HEARTBEAT_QUEUE] }, 'worker started');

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
