import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createVault } from './vault';

const master = randomBytes(32).toString('base64');

describe('vault', () => {
  it('seals and opens a secret, with a fresh data key and IV each time', () => {
    const vault = createVault(master);
    const a = vault.seal('sk-test-secret-value');
    const b = vault.seal('sk-test-secret-value');
    expect(vault.open(a)).toBe('sk-test-secret-value');
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.wrappedKey).not.toBe(b.wrappedKey);
    expect(a.iv).not.toBe(b.iv);
    expect(JSON.stringify(a)).not.toContain('sk-test-secret-value');
  });

  it('refuses a tampered secret or a different master key', () => {
    const vault = createVault(master);
    const sealed = vault.seal('sk-test-secret-value');
    const flipped = Buffer.from(sealed.ciphertext, 'base64');
    flipped[0] = (flipped[0] ?? 0) ^ 1;
    expect(() => vault.open({ ...sealed, ciphertext: flipped.toString('base64') })).toThrow(
      'sealed secret could not be opened',
    );
    expect(() => createVault(randomBytes(32).toString('base64')).open(sealed)).toThrow(
      'sealed secret could not be opened',
    );
  });

  it('never puts the secret in an error message', () => {
    const vault = createVault(master);
    const sealed = vault.seal('sk-test-secret-value');
    try {
      vault.open({ ...sealed, tag: Buffer.alloc(16).toString('base64') });
    } catch (error) {
      expect(String(error)).not.toContain('sk-test');
    }
  });
});
