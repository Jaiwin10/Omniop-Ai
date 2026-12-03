import { describe, expect, it } from 'vitest';
import { formatField, modelHref, parseModelPath, shortTokens } from './format';

describe('formatField', () => {
  it('shows prices in USD with at least cents', () => {
    expect(formatField('input_price', '0.3')).toBe('USD 0.30');
    expect(formatField('cache_read_price', '0.075')).toBe('USD 0.075');
    expect(formatField('output_price', '10')).toBe('USD 10.00');
  });

  it('shows token counts exactly, and a short form', () => {
    expect(formatField('context_window', '1048576')).toBe('1,048,576');
    expect(shortTokens('1048576')).toBe('1.05M');
    expect(shortTokens('128000')).toBe('128K');
    expect(shortTokens('512')).toBe('512');
  });

  it('turns flags, modalities and dates into words', () => {
    expect(formatField('tool_call', 'true')).toBe('Yes');
    expect(formatField('open_weights', 'false')).toBe('No');
    expect(formatField('input_modalities', 'audio,image,pdf,text,video')).toBe(
      'Audio, images, PDFs, text, video',
    );
    expect(formatField('release_date', '2025-06-17')).toBe('17 Jun 2025');
    expect(formatField('knowledge_cutoff', '2025-01')).toBe('Jan 2025');
  });
});

describe('model paths', () => {
  it('round-trips keys that contain slashes and odd characters', () => {
    const href = modelHref('fireworks-ai', 'accounts/fireworks/models/llama-v3p1-8b');
    expect(href).toBe('/models/fireworks-ai/accounts/fireworks/models/llama-v3p1-8b');
    const segments = href.split('/').slice(2);
    expect(parseModelPath(segments)).toEqual({
      provider: 'fireworks-ai',
      model: 'accounts/fireworks/models/llama-v3p1-8b',
    });
    const odd = modelHref('openai', 'gpt-4.1:latest?');
    expect(parseModelPath(odd.split('/').slice(2))).toEqual({
      provider: 'openai',
      model: 'gpt-4.1:latest?',
    });
  });
});
