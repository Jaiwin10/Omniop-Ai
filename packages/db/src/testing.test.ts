import { describe, expect, it } from 'vitest';
import { resetRegistryTables, resetTestDatabase } from './testing';

describe('test database helpers', () => {
  it('refuse a database whose name does not end in _test, before connecting', async () => {
    // Port 1 would fail with a connection error; the refusal must come first.
    const dev = 'postgres://u:p@127.0.0.1:1/omniop_dev';
    const refusal = 'refusing to reset a database whose name does not end in _test';
    await expect(resetTestDatabase(dev)).rejects.toThrow(refusal);
    await expect(resetRegistryTables(dev)).rejects.toThrow(refusal);
  });
});
