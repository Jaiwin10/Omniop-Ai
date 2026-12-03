import type { Expectation } from '@omniop/contracts';

export type Verdict = { pass: boolean | null; reason: string };

/** The whole reply as JSON, or the content of a single fenced block that is the whole reply. */
function jsonOf(output: string): unknown {
  const trimmed = output.trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n?```$/.exec(trimmed);
  return JSON.parse(fenced ? (fenced[1] ?? '') : trimmed);
}

/** Deterministic checks of a model's reply. The reply is data: it is only compared, never run. */
export function evaluate(expected: Expectation, output: string): Verdict {
  switch (expected.kind) {
    case 'exact': {
      const pass = output.trim() === expected.value.trim();
      return { pass, reason: pass ? 'Matches exactly' : 'Does not match exactly' };
    }
    case 'contains': {
      const text = output.toLowerCase();
      const missing = expected.all.filter((phrase) => !text.includes(phrase.toLowerCase()));
      if (missing.length > 0) return { pass: false, reason: `Missing: ${missing.join(', ')}` };
      const present = expected.none.filter((phrase) => text.includes(phrase.toLowerCase()));
      if (present.length > 0) return { pass: false, reason: `Contains: ${present.join(', ')}` };
      return { pass: true, reason: 'Has every required phrase and no forbidden one' };
    }
    case 'json': {
      let value: unknown;
      try {
        value = jsonOf(output);
      } catch {
        return { pass: false, reason: 'Not valid JSON' };
      }
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return { pass: false, reason: 'Not a JSON object' };
      }
      const missing = expected.required.filter((field) => !Object.hasOwn(value, field));
      if (missing.length > 0)
        return { pass: false, reason: `Missing field: ${missing.join(', ')}` };
      return { pass: true, reason: 'Valid JSON with every required field' };
    }
    case 'review':
      return { pass: null, reason: 'Needs your review' };
  }
}
