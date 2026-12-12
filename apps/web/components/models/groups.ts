/** How model facts are grouped on the detail and compare pages. */
export const GROUPS = [
  { id: 'prices', fields: ['input_price', 'output_price', 'cache_read_price'] },
  { id: 'limits', fields: ['context_window', 'max_input_tokens', 'max_output_tokens'] },
  {
    id: 'capabilities',
    fields: ['input_modalities', 'output_modalities', 'tool_call', 'reasoning', 'open_weights'],
  },
  {
    id: 'lifecycle',
    fields: ['maker', 'release_date', 'knowledge_cutoff', 'retirement_date', 'status'],
  },
] as const;
