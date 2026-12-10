import type { Logger } from '@omniop/observability';
import type { IngestOutcome } from '@omniop/registry';

export const REGISTRY_QUEUE = 'registry.ingest';

/** Runs one ingestion of every registry source and logs counts only (never source content). */
export async function handleRegistryIngest(deps: {
  ingest: () => Promise<IngestOutcome[]>;
  /** Stack Watch: re-check watched options once new catalog data has landed. */
  afterIngest?: () => Promise<{ checked: number; raised: number; resolved: number }>;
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
  if (deps.afterIngest && outcomes.some((o) => o.status === 'succeeded')) {
    const counts = await deps.afterIngest();
    deps.logger.info(counts, 'watched options re-checked');
  }
  return outcomes;
}
