/**
 * LiteLLM provider names mapped to models.dev provider ids. Only these LiteLLM entries are used:
 * as a second opinion on the same offerings. Unmapped providers are ignored, not guessed.
 */
export const LITELLM_PROVIDER_ALIASES: Readonly<Record<string, string>> = {
  openai: 'openai',
  anthropic: 'anthropic',
  gemini: 'google',
  mistral: 'mistral',
  groq: 'groq',
  deepseek: 'deepseek',
  xai: 'xai',
  cohere: 'cohere',
  perplexity: 'perplexity',
  cerebras: 'cerebras',
  deepinfra: 'deepinfra',
  together_ai: 'togetherai',
  fireworks_ai: 'fireworks-ai',
};
