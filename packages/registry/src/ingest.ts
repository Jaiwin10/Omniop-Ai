import type { Database } from '@omniop/db';
import { CATALOG_SOURCES, type CatalogSource } from './catalog';
import { fetchSourceJson, SourceFetchError } from './fetch';
import { applyRun, type RunSummary, recordFailedRun } from './store';

export type IngestOutcome =
  | { sourceId: string; status: 'succeeded'; summary: RunSummary }
  | { sourceId: string; status: 'failed'; reason: string };

export type Loader = (source: CatalogSource) => Promise<{ json: unknown; sha256: string }>;

const fetchLoader: Loader = (source) => fetchSourceJson(source.url);

/**
 * Ingests every catalog source in turn. A source that cannot be fetched or parsed gets a failed
 * run with its reason; the others still run, and earlier data is untouched.
 */
export async function ingestAll(
  db: Database,
  options: { now?: Date; load?: Loader; sources?: readonly CatalogSource[] } = {},
): Promise<IngestOutcome[]> {
  const load = options.load ?? fetchLoader;
  const outcomes: IngestOutcome[] = [];
  for (const source of options.sources ?? CATALOG_SOURCES) {
    const now = options.now ?? new Date();
    let loaded: { json: unknown; sha256: string };
    let parsed: ReturnType<CatalogSource['parse']>;
    try {
      loaded = await load(source);
      parsed = source.parse(loaded.json);
    } catch (error) {
      const reason = error instanceof SourceFetchError ? error.reason : 'unreadable';
      await recordFailedRun(db, { source, error: reason, now });
      outcomes.push({ sourceId: source.id, status: 'failed', reason });
      continue;
    }
    try {
      const summary = await applyRun(db, { source, ...parsed, contentSha256: loaded.sha256, now });
      outcomes.push({ sourceId: source.id, status: 'succeeded', summary });
    } catch {
      // applyRun has already marked its run as failed.
      outcomes.push({ sourceId: source.id, status: 'failed', reason: 'apply_failed' });
    }
  }
  return outcomes;
}
