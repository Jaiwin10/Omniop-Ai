/** Facts the registry records about each offering. Prices are USD per 1M tokens. */
export const FIELDS = [
  'input_price',
  'output_price',
  'cache_read_price',
  'context_window',
  'max_input_tokens',
  'max_output_tokens',
  'status',
] as const;
export type Field = (typeof FIELDS)[number];

export const PRICE_FIELDS: readonly Field[] = ['input_price', 'output_price', 'cache_read_price'];
/** Token counts. The context window is the total; the input limit is separate where sources give one. */
export const INTEGER_FIELDS: readonly Field[] = [
  'context_window',
  'max_input_tokens',
  'max_output_tokens',
];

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
