import { describe, expect, it } from 'vitest';
import { resetTestDatabase } from './testing';

describe('resetTestDatabase', () => {
  it('refuses a database whose name does not end in _test, before connecting', async () => {
    // Port 1 would fail with a connection error; the refusal must come first.
    await expect(resetTestDatabase('postgres://u:p@127.0.0.1:1/omniop_dev')).rejects.toThrow(
      'refusing to reset a database whose name does not end in _test',
    );
  });
});
