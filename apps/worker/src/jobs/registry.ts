import type { Logger } from '@omniop/observability';
import type { IngestOutcome } from '@omniop/registry';

export const REGISTRY_QUEUE = 'registry.ingest';

/** Runs one ingestion of every registry source and logs counts only (never source content). */
export async function handleRegistryIngest(deps: {
  ingest: () => Promise<IngestOutcome[]>;
  logger: Logger;
}): Promise<IngestOutcome[]> {
  const outcomes = await deps.ingest();
  for (const outcome of outcomes) {
    if (outcome.status === 'succeeded') {
      const { runId, ...counts } = outcome.summary;
      deps.logger.info({ source: outcome.sourceId, runId, ...counts }, 'registry source ingested');
    } else {
      deps.logger.warn(
        { source: outcome.sourceId, reason: outcome.reason },
        'registry source failed',
      );
    }
  }
  return outcomes;
}
