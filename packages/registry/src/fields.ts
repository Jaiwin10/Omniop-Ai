/** Facts the registry records about each offering. Prices are USD per 1M tokens. */
export const FIELDS = [
  'input_price',
  'output_price',
  'cache_read_price',
  'context_window',
  'max_input_tokens',
  'max_output_tokens',
  'status',
  'release_date',
  'knowledge_cutoff',
  'input_modalities',
  'output_modalities',
  'tool_call',
  'reasoning',
  'open_weights',
  'retirement_date',
  /** Who made the model, as a maker id (e.g. `deepseek`); given by models.dev for resold models. */
  'maker',
] as const;
export type Field = (typeof FIELDS)[number];

export const PRICE_FIELDS: readonly Field[] = ['input_price', 'output_price', 'cache_read_price'];
/** Token counts. The context window is the total; the input limit is separate where sources give one. */
export const INTEGER_FIELDS: readonly Field[] = [
  'context_window',
  'max_input_tokens',
  'max_output_tokens',
];

/** Facts kept as text: dates (YYYY-MM-DD, or YYYY-MM for knowledge), modality lists, true/false. */
export const TEXT_FIELDS: readonly Field[] = [
  'status',
  'release_date',
  'knowledge_cutoff',
  'input_modalities',
  'output_modalities',
  'tool_call',
  'reasoning',
  'open_weights',
  'retirement_date',
  'maker',
];

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MONTH_OR_DATE = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
const MODALITY = /^[a-z0-9_-]{1,20}$/;

/** A calendar date as YYYY-MM-DD, or undefined. */
export const asDate = (value: unknown) =>
  typeof value === 'string' && DATE.test(value) ? value : undefined;
/** A month or date (knowledge cut-offs), or undefined. */
export const asMonthOrDate = (value: unknown) =>
  typeof value === 'string' && MONTH_OR_DATE.test(value) ? value : undefined;
/** `true` / `false` from a real boolean only. */
export const asFlag = (value: unknown) => (typeof value === 'boolean' ? String(value) : undefined);
/** Modalities lower-cased, de-duplicated and sorted; unusable entries dropped. */
export function asModalities(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const clean = [
    ...new Set(
      value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim().toLowerCase())
        .filter((item) => MODALITY.test(item)),
    ),
  ].sort();
  return clean.length > 0 ? clean.join(',') : undefined;
}

/** One offering (a provider's model) as a source describes it. */
export type SourceRecord = {
  providerId: string;
  /** Empty when the source does not name providers (LiteLLM). */
  providerName?: string;
  providerDocsUrl?: string;
  modelKey: string;
  modelName?: string;
  values: Partial<Record<Field, string>>;
};

export type ParseResult = {
  records: SourceRecord[];
  /** Entries that were malformed and left out. */
  skipped: number;
  /** Entries deliberately not used (e.g. providers we cannot map). */
  ignored: number;
};

export class SourceFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SourceFormatError';
  }
}

/** Identifiers from sources: short, printable, no slashes at the ends. */
export const isSafeKey = (value: string) =>
  value.length > 0 && value.length <= 200 && /^[\x21-\x7e]+$/.test(value);
