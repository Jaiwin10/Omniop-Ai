export type AiProviderTier = 'free' | 'paid';

/**
 * Which plan Omniop's own AI provider runs on (AI_PROVIDER_TIER). On Google's free Gemini plan,
 * Google may use what is sent to improve its products, so the privacy copy must say so (ADR-047).
 * Read on the server at request time.
 */
export function aiProviderTier(
  env: Record<string, string | undefined> = process.env,
): AiProviderTier {
  return env.AI_PROVIDER_TIER?.trim().toLowerCase() === 'free' ? 'free' : 'paid';
}
