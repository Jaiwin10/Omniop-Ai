import { z } from 'zod';
import { normalizeDecimal } from '../decimal';
import {
  type Field,
  isSafeKey,
  type ParseResult,
  SourceFormatError,
  type SourceRecord,
} from '../fields';

export { SourceFormatError };

const price = z.number().nonnegative().finite();
const count = z.number().int().nonnegative();

const Provider = z.looseObject({
  name: z.string().min(1).max(200),
  doc: z.string().max(2000).optional(),
  models: z.record(z.string(), z.unknown()),
});

const Model = z.looseObject({
  name: z.string().max(300).optional(),
  status: z.string().min(1).max(40).optional(),
  cost: z
    .looseObject({
      input: price.optional(),
      output: price.optional(),
      cache_read: price.optional(),
    })
    .optional(),
  limit: z
    .looseObject({ context: count.optional(), input: count.optional(), output: count.optional() })
    .optional(),
});

const httpsOnly = (url?: string) => (url?.startsWith('https://') ? url : undefined);

/** models.dev `api.json`: providers, each with models priced in USD per 1M tokens. */
export function parseModelsDev(json: unknown): ParseResult {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new SourceFormatError('models.dev data is not an object of providers');
  }
  const records: SourceRecord[] = [];
  let skipped = 0;
  for (const [providerId, rawProvider] of Object.entries(json)) {
    const provider = Provider.safeParse(rawProvider);
    if (!provider.success || !isSafeKey(providerId)) {
      skipped += 1;
      continue;
    }
    for (const [modelKey, rawModel] of Object.entries(provider.data.models)) {
      const model = Model.safeParse(rawModel);
      if (!model.success || !isSafeKey(modelKey)) {
        skipped += 1;
        continue;
      }
      const { cost, limit, status, name } = model.data;
      const values: Partial<Record<Field, string>> = {};
      if (cost?.input !== undefined) values.input_price = normalizeDecimal(cost.input);
      if (cost?.output !== undefined) values.output_price = normalizeDecimal(cost.output);
      if (cost?.cache_read !== undefined)
        values.cache_read_price = normalizeDecimal(cost.cache_read);
      if (limit?.context) values.context_window = String(limit.context);
      if (limit?.input) values.max_input_tokens = String(limit.input);
      if (limit?.output) values.max_output_tokens = String(limit.output);
      if (status) values.status = status;
      records.push({
        providerId,
        providerName: provider.data.name,
        ...(httpsOnly(provider.data.doc) ? { providerDocsUrl: httpsOnly(provider.data.doc) } : {}),
        modelKey,
        modelName: name ?? modelKey,
        values,
      });
    }
  }
  return { records, skipped, ignored: 0 };
}
