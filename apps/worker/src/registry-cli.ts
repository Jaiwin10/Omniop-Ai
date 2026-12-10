// Runs one registry ingestion now: `pnpm registry:ingest [--source <id>] [--file <id>=<path>]`.
// --file reads a saved copy instead of fetching (offline work, reproducing a run, e2e seeding).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { loadDatabaseEnv } from '@omniop/config';
import { createDatabase } from '@omniop/db';
import { createLogger } from '@omniop/observability';
import {
  applyVerifiedValues,
  CATALOG_SOURCES,
  fetchSourceJson,
  ingestAll,
  VERIFIED_PRICES,
} from '@omniop/registry';

const args = process.argv.slice(2);
const files = new Map<string, string>();
const only = new Set<string>();
for (let i = 0; i < args.length; i++) {
  const value = args[i + 1] ?? '';
  if (args[i] === '--source') only.add(value);
  else if (args[i] === '--file')
    files.set(value.split('=')[0] ?? '', value.split('=').slice(1).join('='));
  else continue;
  i++;
}
const unknown = [...only, ...files.keys()].filter(
  (id) => !CATALOG_SOURCES.some((s) => s.id === id),
);
if (unknown.length > 0) {
  console.error(
    `Unknown source: ${unknown.join(', ')}. Known: ${CATALOG_SOURCES.map((s) => s.id).join(', ')}`,
  );
  process.exit(2);
}

const env = loadDatabaseEnv();
const logger = createLogger({ name: 'registry', level: env.logLevel });
const database = createDatabase(env.databaseUrl, { max: 2 });
try {
  const outcomes = await ingestAll(database.db, {
    sources: CATALOG_SOURCES.filter((source) => only.size === 0 || only.has(source.id)),
    load: async (source) => {
      const path = files.get(source.id);
      if (!path) return fetchSourceJson(source.url);
      const text = await readFile(path);
      return {
        json: JSON.parse(text.toString('utf8')),
        sha256: createHash('sha256').update(text).digest('hex'),
      };
    },
  });
  for (const outcome of outcomes) {
    if (outcome.status === 'succeeded')
      logger.info({ source: outcome.sourceId, ...outcome.summary }, 'ingested');
    else logger.error({ source: outcome.sourceId, reason: outcome.reason }, 'failed');
  }
  // Settle the disputes that were checked on official pages (ADR-045); counts only.
  logger.info(
    await applyVerifiedValues(database.db, VERIFIED_PRICES, new Date()),
    'checked prices applied',
  );
  process.exitCode = outcomes.every((outcome) => outcome.status === 'succeeded') ? 0 : 1;
} finally {
  await database.close();
}
