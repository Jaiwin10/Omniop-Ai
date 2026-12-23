import type {
  ExploreQuery,
  FoundModel,
  ModelDetail,
  ModelList,
  ResolvedField,
} from '@omniop/contracts';
import { type Database, registryDisputes, registrySources } from '@omniop/db';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { DIRECT_PROVIDERS } from './candidates';
import { resolvedFields } from './read';

type Query = Omit<ExploreQuery, 'sort' | 'dir' | 'limit' | 'offset'> &
  Pick<ExploreQuery, 'sort' | 'dir' | 'limit' | 'offset'>;

/** One current-value column, joined as `alias`. */
const join = (alias: string, field: string) =>
  sql.raw(
    `left join registry_current ${alias} on ${alias}.offering_id = o.id and ${alias}.field = '${field}'`,
  );

const JOINS = sql.join(
  [
    join('ip', 'input_price'),
    join('op', 'output_price'),
    join('cw', 'context_window'),
    join('rd', 'release_date'),
    join('st', 'status'),
    join('rt', 'retirement_date'),
    join('im', 'input_modalities'),
    join('tc', 'tool_call'),
    join('rs', 'reasoning'),
    join('ow', 'open_weights'),
    join('mk', 'maker'),
  ],
  sql` `,
);

const SORTS = {
  name: sql`o.display_name`,
  input_price: sql`ip.number`,
  output_price: sql`op.number`,
  context_window: sql`cw.number`,
  release_date: sql`rd.value`,
} as const;

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Numeric filters, each with the field it needs a usable value for. */
function numericFilters(query: Query) {
  const filters: { field: string; usable: SQL; passes: SQL }[] = [];
  if (query.maxInputPrice !== undefined)
    filters.push({
      field: 'input_price',
      usable: sql`ip.number is not null`,
      passes: sql`ip.number <= ${query.maxInputPrice}`,
    });
  if (query.maxOutputPrice !== undefined)
    filters.push({
      field: 'output_price',
      usable: sql`op.number is not null`,
      passes: sql`op.number <= ${query.maxOutputPrice}`,
    });
  if (query.minContext !== undefined)
    filters.push({
      field: 'context_window',
      usable: sql`cw.number is not null`,
      passes: sql`cw.number >= ${query.minContext}`,
    });
  return filters;
}

function otherFilters(query: Query, today: string): SQL[] {
  const conditions: SQL[] = [];
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`;
    // Names also match without spaces, hyphens and slashes, so "Flash-Lite" finds a listing
    // named "Flash Lite" and "llama v3p1 8b" finds "llama-v3p1-8b" (KI-109).
    const squashed = query.q.toLowerCase().replace(/[^a-z0-9.]+/g, '');
    const loose = `%${squashed}%`;
    conditions.push(
      squashed
        ? sql`(o.model_key ilike ${pattern} or o.display_name ilike ${pattern}
            or regexp_replace(lower(o.model_key), '[^a-z0-9.]+', '', 'g') like ${loose}
            or regexp_replace(lower(o.display_name), '[^a-z0-9.]+', '', 'g') like ${loose})`
        : sql`(o.model_key ilike ${pattern} or o.display_name ilike ${pattern})`,
    );
  }
  if (query.provider) conditions.push(sql`o.provider_id = ${query.provider}`);
  if (query.inputModality) {
    conditions.push(sql`position(${`,${query.inputModality},`} in ',' || im.value || ',') > 0`);
  }
  const flag = (alias: string, value: boolean | undefined) => {
    if (value !== undefined) conditions.push(sql`${sql.raw(alias)}.value = ${String(value)}`);
  };
  flag('tc', query.toolCall);
  flag('rs', query.reasoning);
  flag('ow', query.openWeights);
  if (!query.includeRetired) {
    conditions.push(
      sql`coalesce(st.value, '') <> 'deprecated' and (rt.value is null or rt.value > ${today})`,
    );
  }
  return conditions;
}

/** Companies named as a model's maker anywhere in the catalogue. */
const IS_MAKER = (id: SQL) =>
  sql`${id} in (select m.value from registry_current m where m.field = 'maker')`;

/**
 * Sold by the company that made the model. Either the seller is a maker and the listing names
 * it as the maker or names none (unless the model id starts with another maker's id, as when a
 * host lists "google/…" without saying so), or the listing's maker runs this seller under its
 * own name, such as a regional or subscription platform ("amazon-bedrock", "alibaba-cn").
 */
const DIRECT = sql`(
  (${IS_MAKER(sql`o.provider_id`)}
    and (mk.value is null or mk.value = o.provider_id)
    and not (position('/' in o.model_key) > 0
      and split_part(o.model_key, '/', 1) <> o.provider_id
      and ${IS_MAKER(sql`split_part(o.model_key, '/', 1)`)}))
  or (mk.value is not null and starts_with(o.provider_id, mk.value || '-'))
)`;

/** Both prices are known and USD 0. Disputed or unknown prices never count as free. */
const FREE = sql`coalesce(ip.number = 0 and op.number = 0, false)`;

const where = (conditions: SQL[]) =>
  conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;

/**
 * Offerings matching the filters, sorted by a stated fact (missing values last). A numeric filter
 * only admits usable values; offerings it hid because the value is disputed or unknown are counted.
 */
export async function exploreModels(db: Database, query: Query, now: Date): Promise<ModelList> {
  const today = now.toISOString().slice(0, 10);
  const numeric = numericFilters(query);
  const base = otherFilters(query, today);
  const matching = [...base, ...numeric.map((f) => f.passes)];
  const conditions = [
    ...matching,
    ...(query.excludeFree ? [sql`not ${FREE}`] : []),
    ...(query.directOnly ? [DIRECT] : []),
  ];
  const from = sql`from registry_offerings o join registry_providers p on p.id = o.provider_id ${JOINS}`;
  const order = SORTS[query.sort];
  const direction = query.dir === 'desc' ? sql`desc` : sql`asc`;
  const rows = await db.execute<{
    id: string;
    provider_id: string;
    provider_name: string;
    model_key: string;
    display_name: string;
  }>(sql`
    select o.id, o.provider_id, p.name as provider_name, o.model_key, o.display_name
    ${from} ${where(conditions)}
    order by ${order} ${direction} nulls last, o.provider_id, o.model_key
    limit ${query.limit} offset ${query.offset}`);
  const [count] = (
    await db.execute<{ n: number }>(sql`select count(*)::int as n ${from} ${where(conditions)}`)
  ).rows;
  const hidden: ModelList['hidden'] = [];
  for (const filter of numeric) {
    const others = numeric.filter((f) => f !== filter).map((f) => f.passes);
    const [missing] = (
      await db.execute<{ n: number }>(
        sql`select count(*)::int as n ${from} ${where([...base, ...others, sql`not (${filter.usable})`])}`,
      )
    ).rows;
    if (missing && missing.n > 0) hidden.push({ field: filter.field, count: missing.n });
  }
  let freeHidden: number | undefined;
  if (query.excludeFree) {
    const [free] = (
      await db.execute<{ n: number }>(
        sql`select count(*)::int as n ${from} ${where([...matching, ...(query.directOnly ? [DIRECT] : []), FREE])}`,
      )
    ).rows;
    freeHidden = free?.n ?? 0;
  }
  const fields = await resolvedFields(
    db,
    rows.rows.map((r) => r.id),
    now,
  );
  return {
    models: rows.rows.map((row) => ({
      providerId: row.provider_id,
      providerName: row.provider_name,
      modelKey: row.model_key,
      displayName: row.display_name,
      fields: fields.get(row.id) ?? {},
    })),
    total: count?.n ?? 0,
    hidden,
    ...(freeHidden === undefined ? {} : { freeHidden }),
  };
}

/** One offering with every field, its full observation history and its open disputes. */
export async function modelDetail(
  db: Database,
  provider: string,
  model: string,
  now: Date,
): Promise<ModelDetail | null> {
  const found = await db.execute<{
    id: string;
    provider_name: string;
    display_name: string;
  }>(sql`
    select o.id, p.name as provider_name, o.display_name
    from registry_offerings o join registry_providers p on p.id = o.provider_id
    where o.provider_id = ${provider} and o.model_key = ${model}`);
  const offering = found.rows[0];
  if (!offering) return null;
  const fields = (await resolvedFields(db, [offering.id], now)).get(offering.id) ?? {};
  const history = await db.execute<{
    field: string;
    source_id: string;
    source_name: string;
    value: string;
    first_seen_at: Date;
    last_confirmed_at: Date;
  }>(sql`
    select o.field, o.source_id, s.name as source_name, o.value, o.first_seen_at, o.last_confirmed_at
    from registry_observations o join registry_sources s on s.id = o.source_id
    where o.offering_id = ${offering.id}
    order by o.first_seen_at desc, o.field, o.source_id`);
  const disputes = await db
    .select({ field: registryDisputes.field })
    .from(registryDisputes)
    .where(and(eq(registryDisputes.offeringId, offering.id), eq(registryDisputes.status, 'open')));
  return {
    model: {
      providerId: provider,
      providerName: offering.provider_name,
      modelKey: model,
      displayName: offering.display_name,
      fields,
    },
    history: history.rows.map((h) => ({
      field: h.field,
      sourceId: h.source_id,
      sourceName: h.source_name,
      value: h.value,
      firstSeenAt: new Date(h.first_seen_at).toISOString(),
      lastConfirmedAt: new Date(h.last_confirmed_at).toISOString(),
    })),
    openDisputes: disputes.map((d) => d.field),
  };
}

/** Prefixes that libraries put before a model's name, when they differ from the provider's id here. */
const PREFIXES: Record<string, string> = { gemini: 'google', bedrock: 'amazon-bedrock' };

/**
 * Public facts about models by the names code uses, such as `gpt-…` or `anthropic/claude-…`. The
 * company that makes a model answers for it before anyone who resells it.
 */
export async function findModels(
  db: Database,
  names: string[],
  now: Date,
): Promise<Record<string, FoundModel | null>> {
  const asked = names.map((name) => {
    const [first = '', ...rest] = name.toLowerCase().split('/');
    const key = rest.join('/');
    return { name, whole: name.toLowerCase(), key, provider: PREFIXES[first] ?? first };
  });
  const keys = [...new Set(asked.flatMap((a) => (a.key ? [a.whole, a.key] : [a.whole])))];
  const rows = await db.execute<{
    id: string;
    provider_id: string;
    model_key: string;
    display_name: string;
  }>(sql`
    select id, provider_id, model_key, display_name from registry_offerings
    where lower(model_key) in (${sql.join(
      keys.map((k) => sql`${k}`),
      sql`, `,
    )})
    order by provider_id, model_key`);
  const rank = (provider: string) => {
    const at = (DIRECT_PROVIDERS as readonly string[]).indexOf(provider);
    return at < 0 ? DIRECT_PROVIDERS.length : at;
  };
  const best = (matches: typeof rows.rows) =>
    [...matches].sort((a, b) => rank(a.provider_id) - rank(b.provider_id))[0];
  const chosen = asked.map((a) => {
    const named = (key: string) => rows.rows.filter((r) => r.model_key.toLowerCase() === key);
    return {
      name: a.name,
      row:
        (a.key && named(a.key).find((r) => r.provider_id === a.provider)) ||
        best(named(a.whole)) ||
        (a.key && best(named(a.key))) ||
        undefined,
    };
  });
  const ids = [...new Set(chosen.flatMap((c) => (c.row ? [c.row.id] : [])))];
  const fields = ids.length > 0 ? await resolvedFields(db, ids, now) : new Map();
  const sources = await db.select().from(registrySources);
  const nameOf = (id: string) => sources.find((s) => s.id === id)?.name ?? id;
  return Object.fromEntries(
    chosen.map(({ name, row }) => {
      if (!row) return [name, null];
      const known: Record<string, ResolvedField | undefined> = fields.get(row.id) ?? {};
      const value = (field: string) => known[field]?.value ?? undefined;
      const retiring = value('retirement_date') ? known.retirement_date : known.status;
      const source = retiring?.sources[0];
      const said = value('retirement_date') || value('status') === 'deprecated';
      return [
        name,
        {
          providerId: row.provider_id,
          modelKey: row.model_key,
          displayName: row.display_name,
          ...(value('input_price') ? { inputPerM: value('input_price') } : {}),
          ...(value('output_price') ? { outputPerM: value('output_price') } : {}),
          ...(value('status') === 'deprecated' ? { deprecated: true } : {}),
          ...(value('retirement_date') ? { retirementDate: value('retirement_date') } : {}),
          ...(said && source
            ? { source: nameOf(source.sourceId), confirmedAt: source.lastConfirmedAt }
            : {}),
        },
      ];
    }),
  );
}
