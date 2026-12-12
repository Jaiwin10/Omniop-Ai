import type { Database } from '@omniop/db';
import { sql } from 'drizzle-orm';
import { resolvedFields } from './read';
import { STALE_AFTER_DAYS } from './resolve';

/**
 * Providers that sell their models directly (or as the major clouds), used for architecture
 * choices. Resellers stay visible in the explorer (KI-41). A filter, not a ranking.
 */
export const DIRECT_PROVIDERS = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'xai',
  'cohere',
  'amazon-bedrock',
  'azure',
  'groq',
  'togetherai',
  'fireworks-ai',
] as const;

export type Candidate = {
  offeringId: string;
  providerId: string;
  modelKey: string;
  displayName: string;
  inputPerM: string;
  outputPerM: string;
  cachedInputPerM?: string;
  contextWindow?: number;
  reasoning: boolean;
  openWeights: boolean;
  toolCall: boolean;
  inputModalities: string[];
  outputModalities: string[];
  releaseDate?: string;
  /** A price used here has not been re-confirmed for more than seven days. */
  stale: boolean;
};

export type Needs = {
  inputModalities?: string[];
  outputModalities?: string[];
  toolCall?: boolean;
  openWeights?: boolean;
};

const has = (alias: string, modality: string) =>
  sql`position(${`,${modality},`} in ',' || coalesce(${sql.raw(alias)}.value, '') || ',') > 0`;

/** Current, priced models from direct providers that meet every need. */
export async function candidateModels(db: Database, needs: Needs, now: Date): Promise<Candidate[]> {
  const today = now.toISOString().slice(0, 10);
  const staleBefore = new Date(now.getTime() - STALE_AFTER_DAYS * 86_400_000);
  const conditions = [
    sql`o.provider_id in (${sql.join(
      DIRECT_PROVIDERS.map((p) => sql`${p}`),
      sql`, `,
    )})`,
    sql`ip.number is not null and op.number is not null`,
    // USD 0 for both is a free tier or a missing price, not what running it costs (KI-86).
    sql`not (ip.number = 0 and op.number = 0)`,
    sql`coalesce(st.value, '') <> 'deprecated' and (rt.value is null or rt.value > ${today})`,
    ...(needs.inputModalities ?? []).map((m) => has('im', m)),
    ...(needs.outputModalities ?? []).map((m) => has('om', m)),
    ...(needs.toolCall ? [sql`tc.value = 'true'`] : []),
    ...(needs.openWeights ? [sql`ow.value = 'true'`] : []),
  ];
  const join = (alias: string, field: string) =>
    sql.raw(
      `left join registry_current ${alias} on ${alias}.offering_id = o.id and ${alias}.field = '${field}'`,
    );
  const rows = await db.execute<{
    id: string;
    provider_id: string;
    model_key: string;
    display_name: string;
    input: string;
    output: string;
    cached: string | null;
    context: string | null;
    reasoning: string | null;
    open_weights: string | null;
    tool_call: string | null;
    release: string | null;
    input_modalities: string | null;
    output_modalities: string | null;
    confirmed: Date;
  }>(sql`
    select o.id, o.provider_id, o.model_key, o.display_name,
      ip.number::text as input, op.number::text as output, cr.number::text as cached,
      cw.number::text as context, rs.value as reasoning, ow.value as open_weights,
      tc.value as tool_call, rd.value as release,
      im.value as input_modalities, om.value as output_modalities,
      least(ip.last_confirmed_at, op.last_confirmed_at) as confirmed
    from registry_offerings o
    ${join('ip', 'input_price')} ${join('op', 'output_price')} ${join('cr', 'cache_read_price')}
    ${join('cw', 'context_window')} ${join('rs', 'reasoning')} ${join('ow', 'open_weights')}
    ${join('tc', 'tool_call')} ${join('rd', 'release_date')} ${join('st', 'status')}
    ${join('rt', 'retirement_date')} ${join('im', 'input_modalities')} ${join('om', 'output_modalities')}
    where ${sql.join(conditions, sql` and `)}
    order by o.provider_id, o.model_key`);
  return rows.rows.map((r) => ({
    offeringId: r.id,
    providerId: r.provider_id,
    modelKey: r.model_key,
    displayName: r.display_name,
    inputPerM: r.input,
    outputPerM: r.output,
    ...(r.cached ? { cachedInputPerM: r.cached } : {}),
    ...(r.context ? { contextWindow: Number(r.context) } : {}),
    reasoning: r.reasoning === 'true',
    openWeights: r.open_weights === 'true',
    toolCall: r.tool_call === 'true',
    inputModalities: r.input_modalities ? r.input_modalities.split(',') : [],
    outputModalities: r.output_modalities ? r.output_modalities.split(',') : [],
    ...(r.release ? { releaseDate: r.release } : {}),
    stale: new Date(r.confirmed) < staleBefore,
  }));
}

/** Whether a candidate meets the needs (the same rules as the query, for filtering in memory). */
export function meets(candidate: Candidate, needs: Needs): boolean {
  return (
    (needs.inputModalities ?? []).every((m) => candidate.inputModalities.includes(m)) &&
    (needs.outputModalities ?? []).every((m) => candidate.outputModalities.includes(m)) &&
    (!needs.toolCall || candidate.toolCall) &&
    (!needs.openWeights || candidate.openWeights)
  );
}

/** The registry facts behind chosen candidates: every field with its sources and dates. */
export const evidenceFor = resolvedFields;
