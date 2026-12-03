import { describe, expect, it } from 'vitest';
import { canonicalValue, InvalidValueError } from './read';

describe('canonicalValue (an admin-checked value for a field)', () => {
  it('normalizes prices and token counts', () => {
    expect(canonicalValue('input_price', '1.250')).toBe('1.25');
    expect(canonicalValue('context_window', '1048576')).toBe('1048576');
    expect(() => canonicalValue('context_window', '1M')).toThrow(InvalidValueError);
  });

  it('accepts dates, months, flags and modality lists in their stored forms only', () => {
    expect(canonicalValue('release_date', '2025-06-17')).toBe('2025-06-17');
    expect(() => canonicalValue('release_date', '17/06/2025')).toThrow(InvalidValueError);
    expect(canonicalValue('knowledge_cutoff', '2025-01')).toBe('2025-01');
    expect(canonicalValue('tool_call', 'true')).toBe('true');
    expect(() => canonicalValue('tool_call', 'yes')).toThrow(InvalidValueError);
    expect(canonicalValue('input_modalities', 'Text, image')).toBe('image,text');
    expect(() => canonicalValue('input_modalities', '')).toThrow(InvalidValueError);
  });
});
