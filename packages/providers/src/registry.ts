import { createAnthropicProvider } from './anthropic';
import { createGeminiProvider } from './gemini';
import { createOpenAIProvider } from './openai';
import type { ModelProvider } from './types';

/** Registry provider ids that have an adapter, for running people's own keys (ProofLab). */
export const BYOK_PROVIDERS = ['google', 'anthropic', 'openai'] as const;
export type ByokProvider = (typeof BYOK_PROVIDERS)[number];

export const isByokProvider = (id: string): id is ByokProvider =>
  (BYOK_PROVIDERS as readonly string[]).includes(id);

/** The adapter for a registry provider id with a person's own key. */
export function providerFor(providerId: string, apiKey: string): ModelProvider {
  if (providerId === 'google') return createGeminiProvider({ apiKey });
  if (providerId === 'anthropic') return createAnthropicProvider({ apiKey });
  if (providerId === 'openai') return createOpenAIProvider({ apiKey });
  throw new Error(`no adapter for provider ${providerId}`);
}
