// Development and tests only (AI_PROVIDER=fake, refused in production): a keyword-based stand-in
// for the extraction model, so the intake flow can run end to end without a real model.

const KEYWORDS: [RegExp, string][] = [
  [/assistant|chatbot|\bchat\b/i, 'chat_assistant'],
  [/summar/i, 'summarization'],
  [/classif|categor|triage/i, 'classification'],
  [/extract|pull out/i, 'extraction'],
  [/translat|multilingual/i, 'translation'],
  [/payment|subscription|checkout/i, 'payments'],
  [/sign[- ]?in|accounts?\b|log ?in/i, 'user_accounts'],
  [/upload/i, 'file_upload'],
  [/document|pdf/i, 'document_parsing'],
  [/search|retriev/i, 'semantic_search'],
  [/remind|notif|email/i, 'notifications'],
  [/book|schedul|calendar/i, 'scheduling'],
  [/dashboard|report|analytics/i, 'analytics'],
];

const GREETING =
  /^(hi|hello|hey|hiya|yo|sup|what'?s up|thanks|thank you|good (morning|afternoon|evening))[\s!.?]*$/i;

export function fakeExtraction(prompt: string): string {
  const description = /<description>\n([\s\S]*?)\n<\/description>/.exec(prompt)?.[1] ?? prompt;
  // Like the real model, a bare greeting or thanks is not a project.
  if (GREETING.test(description.trim())) return JSON.stringify({ notAProject: true });
  const capabilities = KEYWORDS.filter(([pattern]) => pattern.test(description)).map(([, id]) => ({
    id,
    origin: 'assumed',
  }));
  const users = /(\d[\d,]*)\s+users/i.exec(description);
  const firstSentence = description.split(/(?<=[.!?])\s/)[0]?.trim() || description.trim();
  return JSON.stringify({
    summary: firstSentence.slice(0, 300) || 'A new project.',
    capabilities,
    ...(users
      ? {
          monthlyUsers: {
            value: Number(users[1]?.replaceAll(',', '')),
            origin: 'stated',
            quote: users[0],
          },
        }
      : {}),
  });
}
