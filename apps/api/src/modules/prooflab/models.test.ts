import { describe, expect, it } from 'vitest';
import { type LabModel, labModels } from './models';

const model = (modelKey: string, outputModalities: string[] = ['text'], providerId = 'openai') =>
  ({
    providerId,
    modelKey,
    displayName: modelKey,
    inputModalities: ['text'],
    outputModalities,
  }) satisfies LabModel;

const keys = (models: LabModel[]) => labModels(models).map((m) => m.modelKey);

describe('the models ProofLab offers (KI-110)', () => {
  it('keeps text models and leaves out speech, embedding, live, image and search models', () => {
    expect(
      keys([
        model('gpt-5.4-mini'),
        model('text-embedding-3-small'),
        model('gpt-4o-mini-tts', []),
        model('gpt-4o-transcribe', []),
        model('gpt-realtime-2', []),
        model('gpt-audio-mini', []),
        model('gpt-5-search-api', []),
        model('gemini-3-pro-image', ['image', 'text'], 'google'),
        model('gemini-3.1-flash-live-preview', ['audio', 'text'], 'google'),
        model('gemini-nano-banana-3', [], 'google'),
        model('gemini-3.6-flash', ['text'], 'google'),
      ]),
    ).toEqual(['gpt-5.4-mini', 'gemini-3.6-flash']);
  });

  it('keeps a model whose abilities are unknown when its name gives no reason to drop it', () => {
    expect(keys([model('claude-mythos-5', [], 'anthropic')])).toEqual(['claude-mythos-5']);
  });

  it('leaves out fine-tuned copies, which belong to one customer', () => {
    expect(keys([model('ft:gpt-4.1-mini-2025-04-14'), model('gpt-4.1-mini')])).toEqual([
      'gpt-4.1-mini',
    ]);
  });

  it('shows a dated snapshot only when its plain name is not listed', () => {
    expect(
      keys([
        model('gpt-5.2'),
        model('gpt-5.2-2025-12-11'),
        model('gpt-5.4-nano-2026-03-17'),
        model('claude-haiku-4-5', ['text'], 'anthropic'),
        model('claude-haiku-4-5-20251001', ['text'], 'anthropic'),
      ]),
    ).toEqual(['gpt-5.2', 'gpt-5.4-nano-2026-03-17', 'claude-haiku-4-5']);
  });

  it('leaves out models that cannot read text', () => {
    expect(
      keys([{ ...model('vision-only'), inputModalities: ['image'] }, model('gpt-5.4')]),
    ).toEqual(['gpt-5.4']);
  });
});
