import { describe, expect, it } from 'vitest';
import { EmailSchema, normalizeEmail } from './email';

describe('normalizeEmail', () => {
  it('trims and lower-cases, and changes nothing else', () => {
    expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com');
    expect(normalizeEmail('ana.b+beta@example.com')).toBe('ana.b+beta@example.com');
  });
});

describe('EmailSchema', () => {
  it('outputs the normalized address', () => {
    expect(EmailSchema.parse('  Ana@Example.COM ')).toBe('ana@example.com');
  });

  it.each(['ana@', 'a b@x.io', '@x.io', `${'a'.repeat(245)}@example.com`])(
    'rejects %s',
    (value) => {
      expect(EmailSchema.safeParse(value).success).toBe(false);
    },
  );
});
