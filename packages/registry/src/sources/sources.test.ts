import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLiteLlm } from './litellm';
import { parseModelsDev, SourceFormatError } from './models-dev';

const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), 'utf8')) as unknown;
const find = <T extends { providerId: string; modelKey: string }>(
  records: T[],
  provider: string,
  key: string,
) => records.find((record) => record.providerId === provider && record.modelKey === key);

describe('parseModelsDev', () => {
  const { records, skipped } = parseModelsDev(fixture('models-dev.json'));

  it('reads prices per million tokens, limits and status', () => {
    expect(skipped).toBe(0);
    expect(find(records, 'google', 'gemini-2.5-flash')).toMatchObject({
      providerName: 'Google',
      values: {
        input_price: '0.3',
        output_price: '2.5',
        cache_read_price: '0.03',
        context_window: '1048576',
        max_output_tokens: '65536',
        status: 'deprecated',
      },
    });
  });

  it('records who made the model from its canonical id, and nothing when none is given', () => {
    const result = parseModelsDev({
      coralbricks: {
        name: 'Coral Bricks',
        models: {
          resold: { canonical_model_id: 'deepseek/deepseek-v4.1-flash' },
          own: {},
          odd: { canonical_model_id: 'no-slash' },
          unsafe: { canonical_model_id: 'Bad Maker!/x' },
          long: { canonical_model_id: `${'a'.repeat(101)}/x` },
        },
      },
    });
    const maker = (key: string) => result.records.find((r) => r.modelKey === key)?.values.maker;
    expect(maker('resold')).toBe('deepseek');
    expect(maker('own')).toBeUndefined();
    expect(maker('odd')).toBeUndefined();
    expect(maker('unsafe')).toBeUndefined();
    expect(maker('long')).toBeUndefined();
    expect(find(records, 'google', 'gemini-2.5-flash')?.values.maker).toBe('google');
  });

  it('keeps the context window and a separate input limit when both are given', () => {
    const result = parseModelsDev({
      openai: {
        id: 'openai',
        name: 'OpenAI',
        models: { m: { limit: { context: 400000, input: 272000, output: 128000 } } },
      },
    });
    expect(result.records[0]?.values).toMatchObject({
      context_window: '400000',
      max_input_tokens: '272000',
      max_output_tokens: '128000',
    });
  });

  it('skips and counts malformed models without failing the run', () => {
    const broken = {
      google: {
        id: 'google',
        name: 'Google',
        models: { good: { name: 'Good', cost: { input: 1 } }, bad: { cost: { input: 'abc' } } },
      },
    };
    const result = parseModelsDev(broken);
    expect(result.records.map((record) => record.modelKey)).toEqual(['good']);
    expect(result.skipped).toBe(1);
  });

  it('refuses data that is not a catalog at all', () => {
    expect(() => parseModelsDev(['not', 'an', 'object'])).toThrow(SourceFormatError);
  });
});

describe('parseLiteLlm', () => {
  const { records, skipped, ignored } = parseLiteLlm(fixture('litellm.json'));

  it('maps providers, strips the provider prefix and converts per-token prices', () => {
    expect(find(records, 'google', 'gemini-2.5-flash')).toMatchObject({
      values: {
        input_price: '0.3',
        output_price: '2.5',
        cache_read_price: '0.03',
        max_input_tokens: '1048576',
        max_output_tokens: '65536',
      },
    });
    expect(find(records, 'openai', 'gpt-4o-mini')?.values.input_price).toBe('0.15');
  });

  it('reports an input limit as an input limit, never as the whole context window', () => {
    expect(find(records, 'google', 'gemini-2.5-flash')?.values.context_window).toBeUndefined();
  });

  it('ignores the sample entry and providers it cannot map', () => {
    expect(skipped).toBe(0);
    expect(ignored).toBeGreaterThanOrEqual(1);
    expect(records.some((record) => record.modelKey.includes('bria'))).toBe(false);
    expect(records.some((record) => record.modelKey === 'sample_spec')).toBe(false);
  });

  it('skips and counts entries with invalid prices', () => {
    const result = parseLiteLlm({
      'gpt-x': { litellm_provider: 'openai', input_cost_per_token: 'abc' },
      'gpt-y': { litellm_provider: 'openai', input_cost_per_token: 1e-6 },
    });
    expect(result.records.map((record) => record.modelKey)).toEqual(['gpt-y']);
    expect(result.skipped).toBe(1);
  });
});

describe('capability and lifecycle fields', () => {
  it('models.dev gives release, knowledge, modalities and capabilities', () => {
    const { records } = parseModelsDev(fixture('models-dev.json'));
    expect(find(records, 'google', 'gemini-2.5-flash')?.values).toMatchObject({
      release_date: '2025-06-17',
      knowledge_cutoff: '2025-01',
      input_modalities: 'audio,image,pdf,text,video',
      output_modalities: 'text',
      tool_call: 'true',
      reasoning: 'true',
      open_weights: 'false',
    });
  });

  it('a malformed value is left out for that field only, and modalities are normalized', () => {
    const { records, skipped } = parseModelsDev({
      acme: {
        name: 'Acme',
        models: {
          'acme-1': {
            name: 'Acme 1',
            release_date: 'June 2025',
            knowledge: '2024-13',
            tool_call: 'yes',
            modalities: { input: ['Text', 'IMAGE', 'hologram', 'text'], output: ['text'] },
            cost: { input: 1, output: 2 },
          },
        },
      },
    });
    expect(skipped).toBe(0);
    const values = find(records, 'acme', 'acme-1')?.values ?? {};
    expect(values.release_date).toBeUndefined();
    expect(values.knowledge_cutoff).toBeUndefined();
    expect(values.tool_call).toBeUndefined();
    expect(values.input_modalities).toBe('hologram,image,text');
    expect(values.input_price).toBe('1');
  });

  it('LiteLLM gives retirement dates and the tool-use and reasoning flags only', () => {
    const { records } = parseLiteLlm(fixture('litellm.json'));
    const flash = find(records, 'google', 'gemini-2.5-flash')?.values ?? {};
    expect(flash.retirement_date).toBe('2026-12-01');
    expect(flash.input_modalities).toBeUndefined();
    expect(flash.open_weights).toBeUndefined();
  });

  it('LiteLLM flags count only when they are real booleans', () => {
    const { records } = parseLiteLlm({
      'gpt-a': {
        litellm_provider: 'openai',
        input_cost_per_token: 0.000001,
        supports_function_calling: true,
        supports_reasoning: false,
        supports_vision: true,
      },
      'gpt-b': {
        litellm_provider: 'openai',
        input_cost_per_token: 0.000001,
        supports_function_calling: 'yes',
      },
    });
    expect(find(records, 'openai', 'gpt-a')?.values).toMatchObject({
      tool_call: 'true',
      reasoning: 'false',
    });
    expect(find(records, 'openai', 'gpt-a')?.values.input_modalities).toBeUndefined();
    const b = find(records, 'openai', 'gpt-b')?.values ?? {};
    expect(b.tool_call).toBeUndefined();
    expect(b.reasoning).toBeUndefined();
  });
});
