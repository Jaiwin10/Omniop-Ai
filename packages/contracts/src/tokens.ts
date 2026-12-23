import type { CapabilityId } from './project';

/** Tokens per call by capability: documented assumptions, shown to people and editable. */
export const TYPICAL_TOKENS: Partial<Record<CapabilityId, { in: number; out: number }>> = {
  summarization: { in: 2000, out: 300 },
  text_generation: { in: 500, out: 500 },
  chat_assistant: { in: 1500, out: 400 },
  classification: { in: 300, out: 20 },
  extraction: { in: 1500, out: 200 },
  translation: { in: 500, out: 600 },
  moderation: { in: 300, out: 10 },
  recommendations: { in: 500, out: 100 },
  document_parsing: { in: 3000, out: 1000 },
  ocr: { in: 1000, out: 500 },
  image_understanding: { in: 1000, out: 200 },
  code_generation: { in: 3000, out: 1500 },
  speech_to_text: { in: 1000, out: 300 },
  text_to_speech: { in: 300, out: 1000 },
  image_generation: { in: 100, out: 1300 },
};
