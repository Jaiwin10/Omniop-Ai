import { CAPABILITY_IDS, type ProjectBrief } from '@omniop/contracts';
import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from './capabilities';
import { decompose } from './decompose';

const brief = (ids: string[], extra: Partial<ProjectBrief> = {}): ProjectBrief => ({
  summary: 'A test project',
  capabilities: ids.map((id) => ({ id: id as never, origin: 'stated' as const })),
  integrations: [],
  constraints: [],
  skippedQuestions: [],
  ...extra,
});
const one = (b: ProjectBrief) => {
  const [component] = decompose(b);
  if (!component) throw new Error('expected a component');
  return component;
};

describe('decompose', () => {
  it('every capability has a name, a description and a verdict rule', () => {
    for (const id of CAPABILITY_IDS) {
      expect(CAPABILITIES[id].name.length).toBeGreaterThan(0);
      expect(one(brief([id])).verdict).toMatch(/^(no_ai|ai_optional|ai_needed)$/);
    }
  });

  it('payments are conventional software, with deterministic code named as the reason', () => {
    const payments = one(brief(['payments']));
    expect(payments.verdict).toBe('no_ai');
    expect(payments.reason).toMatch(/deterministic|exact/i);
    expect(payments.aiOption).toBeNull();
  });

  it('summarization needs AI', () => {
    expect(one(brief(['summarization'])).verdict).toBe('ai_needed');
  });

  it('classification is optional AI and offers both routes', () => {
    const c = one(brief(['classification']));
    expect(c.verdict).toBe('ai_optional');
    expect(c.nonAiOption.length).toBeGreaterThan(0);
    expect(c.aiOption?.length).toBeGreaterThan(0);
  });

  it('classification across several languages leans on a model, and says why', () => {
    const multi = one(
      brief(['classification'], {
        languages: { value: ['English', 'Hindi', 'Tamil'], origin: 'stated' },
      }),
    );
    expect(multi.verdict).toBe('ai_optional');
    expect(multi.reason).toMatch(/languages/i);
  });

  it('ocr needs AI but points to specialised services, not necessarily a language model', () => {
    expect(one(brief(['ocr'])).aiOption).toMatch(/OCR/);
  });

  it('keeps the order of the brief and handles no capabilities', () => {
    expect(decompose(brief(['summarization', 'payments'])).map((c) => c.capability)).toEqual([
      'summarization',
      'payments',
    ]);
    expect(decompose(brief([]))).toEqual([]);
  });
});
