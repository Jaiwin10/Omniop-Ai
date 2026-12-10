import type { ModelFacts } from '@omniop/contracts';
import type { Database } from '@omniop/db';
import { sql } from 'drizzle-orm';
import { normalizeDecimal } from './decimal';

/**
 * Today's facts for these offerings only (Stack Watch reads nothing else). A price is null when
 * it is not usable (disputed or missing); an offering with no current values has left the catalog.
 */
export async function factsFor(
  db: Database,
  offeringIds: readonly string[],
): Promise<Map<string, ModelFacts>> {
  if (offeringIds.length === 0) return new Map();
  const rows = await db.execute<{
    id: string;
    provider_id: string;
    model_key: string;
    display_name: string;
    input: string | null;
    output: string | null;
    retirement: string | null;
    status: string | null;
    fields: string;
  }>(sql`
    select o.id, o.provider_id, o.model_key, o.display_name,
      max(c.number::text) filter (where c.field = 'input_price') as input,
      max(c.number::text) filter (where c.field = 'output_price') as output,
      max(c.value) filter (where c.field = 'retirement_date') as retirement,
      max(c.value) filter (where c.field = 'status') as status,
      count(c.field)::text as fields
    from registry_offerings o
    left join registry_current c on c.offering_id = o.id
    where o.id in (${sql.join(
      offeringIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    group by o.id`);
  return new Map(
    rows.rows.map((r) => [
      r.id,
      {
        offeringId: r.id,
        providerId: r.provider_id,
        modelKey: r.model_key,
        displayName: r.display_name,
        present: Number(r.fields) > 0,
        inputPerM: r.input === null ? null : normalizeDecimal(r.input),
        outputPerM: r.output === null ? null : normalizeDecimal(r.output),
        retirementDate: r.retirement,
        deprecated: r.status === 'deprecated',
      },
    ]),
  );
}
