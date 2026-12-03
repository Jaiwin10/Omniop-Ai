import { z } from 'zod';
import { perTokenToPerMillion } from '../decimal';
import {
  asDate,
  type Field,
  isSafeKey,
  type ParseResult,
  SourceFormatError,
  type SourceRecord,
} from '../fields';
import { LITELLM_PROVIDER_ALIASES } from '../providers';

const perToken = z.number().nonnegative().finite();
const tokens = z.number().int().positive();

const Entry = z.looseObject({
  litellm_provider: z.string().min(1).max(100),
  input_cost_per_token: perToken.optional(),
  output_cost_per_token: perToken.optional(),
  cache_read_input_token_cost: perToken.optional(),
  max_input_tokens: tokens.optional(),
  max_output_tokens: tokens.optional(),
});

/**
 * LiteLLM's price list: one entry per model key, priced in USD per token. Used only for providers
 * we can map to the registry's provider ids.
 */
export function parseLiteLlm(json: unknown): ParseResult {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new SourceFormatError('LiteLLM data is not an object of models');
  }
  const records: SourceRecord[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let ignored = 0;
  for (const [key, raw] of Object.entries(json)) {
    if (key === 'sample_spec') continue;
    const provider = (raw as { litellm_provider?: unknown } | null)?.litellm_provider;
    const providerId =
      typeof provider === 'string' ? LITELLM_PROVIDER_ALIASES[provider] : undefined;
    if (!providerId) {
      ignored += 1;
      continue;
    }
    const entry = Entry.safeParse(raw);
    if (!entry.success) {
      skipped += 1;
      continue;
    }
    const prefix = `${entry.data.litellm_provider}/`;
    const modelKey = key.startsWith(prefix) ? key.slice(prefix.length) : key;
    const identity = `${providerId}/${modelKey}`;
    if (!isSafeKey(modelKey) || seen.has(identity)) {
      ignored += 1;
      continue;
    }
    seen.add(identity);
    const values: Partial<Record<Field, string>> = {};
    const { input_cost_per_token, output_cost_per_token, cache_read_input_token_cost } = entry.data;
    if (input_cost_per_token !== undefined)
      values.input_price = perTokenToPerMillion(input_cost_per_token);
    if (output_cost_per_token !== undefined)
      values.output_price = perTokenToPerMillion(output_cost_per_token);
    if (cache_read_input_token_cost !== undefined) {
      values.cache_read_price = perTokenToPerMillion(cache_read_input_token_cost);
    }
    // LiteLLM's limit is on input only; models.dev's context window includes output.
    if (entry.data.max_input_tokens) values.max_input_tokens = String(entry.data.max_input_tokens);
    if (entry.data.max_output_tokens)
      values.max_output_tokens = String(entry.data.max_output_tokens);
    // Only the retirement date: capability flags use another vocabulary (not mapped yet).
    const retirement = asDate((raw as Record<string, unknown>).deprecation_date);
    if (retirement) values.retirement_date = retirement;
    records.push({ providerId, modelKey, values });
  }
  return { records, skipped, ignored };
}
