/** A scheduled no-op job: its completion proves the queue and worker are alive end to end. */
export const HEARTBEAT_QUEUE = 'system.heartbeat';

export async function handleHeartbeat(deps: { now(): Date }): Promise<{ receivedAt: string }> {
  return { receivedAt: deps.now().toISOString() };
}
