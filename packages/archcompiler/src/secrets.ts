/** Keys as providers write them. The start of a key says whose it is; the rest is never shown. */
const KEYS: [RegExp, string][] = [
  [/\bsk-ant-[\w-]{20,}/g, 'Anthropic'],
  [/\bsk-or-v1-[0-9a-f]{32,}/g, 'OpenRouter'],
  [/\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/g, 'OpenAI'],
  [/\bAIza[\w-]{35}/g, 'Google'],
  [/\bgsk_[A-Za-z0-9]{40,}/g, 'Groq'],
  [/\bxai-[A-Za-z0-9]{40,}/g, 'xAI'],
  [/\bhf_[A-Za-z0-9]{30,}/g, 'Hugging Face'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'Amazon'],
];

/** `your-key-here`, `sk-xxxx…` and the like are examples, not keys. */
function real(key: string): boolean {
  const body = key.replace(
    /^(sk-(ant-|or-v1-|proj-|svcacct-|admin-)?|AIza|gsk_|xai-|hf_|AKIA)/,
    '',
  );
  if (/your|example|test|fake|dummy|placeholder|x{4,}|1234|0000|\.\.\./i.test(body)) return false;
  return /\d/.test(body) && /[a-z]/i.test(body) && new Set(body).size >= 10;
}

export type FoundKey = { from: number; to: number; owner: string };

export function findKeys(text: string): FoundKey[] {
  const found: FoundKey[] = [];
  for (const [pattern, owner] of KEYS) {
    for (const match of text.matchAll(pattern)) {
      const from = match.index;
      const to = from + match[0].length;
      if (real(match[0]) && !found.some((f) => from < f.to && to > f.from)) {
        found.push({ from, to, owner });
      }
    }
  }
  return found;
}

/** The text with everything that looks like a key cut after its first characters. */
export function hideKeys(text: string): string {
  let out = text;
  for (const [pattern] of KEYS) out = out.replace(pattern, (key) => `${key.slice(0, 5)}…`);
  return out;
}
