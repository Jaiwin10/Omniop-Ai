import { describe, expect, it } from 'vitest';
import { safeNext } from './safe-next';

describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/account')).toBe('/account');
    expect(safeNext('/account?tab=privacy#delete')).toBe('/account?tab=privacy#delete');
  });

  it.each([
    null,
    undefined,
    '',
    '//evil.example',
    'https://evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
  ])('sends %s home instead', (value) => {
    expect(safeNext(value)).toBe('/');
  });
});
