import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createVault, keyIdOf } from './vault';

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

  describe('rotation (KI-54)', () => {
    const oldKey = randomBytes(32).toString('base64');
    const newKey = randomBytes(32).toString('base64');

    it('marks each sealed secret with the id of the key that wrapped it, not the key', () => {
      const sealed = createVault(newKey).seal('sk-test-secret-value', 'ws:openai');
      expect(sealed.keyId).toMatch(/^[0-9a-f]{16}$/);
      expect(sealed.keyId).toBe(keyIdOf(newKey));
      expect(JSON.stringify(sealed)).not.toContain(newKey);
    });

    it('opens secrets sealed under a retired key, and only says they need re-wrapping', () => {
      const old = createVault(oldKey).seal('sk-test-secret-value', 'ws:openai');
      const rotated = createVault(newKey, [oldKey]);
      expect(rotated.open(old, 'ws:openai')).toBe('sk-test-secret-value');
      expect(rotated.needsRewrap(old)).toBe(true);
      expect(rotated.needsRewrap(rotated.seal('x', 'ws:openai'))).toBe(false);
      expect(() => createVault(newKey).open(old, 'ws:openai')).toThrow(
        'sealed secret could not be opened',
      );
    });

    it('opens secrets sealed before key ids existed', () => {
      const { keyId: _ignored, ...legacy } = createVault(oldKey).seal('sk-legacy', 'ws:google');
      const rotated = createVault(newKey, [oldKey]);
      expect(rotated.open(legacy, 'ws:google')).toBe('sk-legacy');
      expect(rotated.needsRewrap(legacy)).toBe(true);
    });

    it('re-wraps under the current key without touching the secret, so the old key can go', () => {
      const old = createVault(oldKey).seal('sk-test-secret-value', 'ws:openai');
      const rewrapped = createVault(newKey, [oldKey]).rewrap(old, 'ws:openai');
      expect(rewrapped.keyId).toBe(keyIdOf(newKey));
      expect(rewrapped.ciphertext).toBe(old.ciphertext);
      expect(createVault(newKey).open(rewrapped, 'ws:openai')).toBe('sk-test-secret-value');
      expect(() => createVault(newKey).rewrap(old, 'ws:other')).toThrow(
        'sealed secret could not be opened',
      );
    });

    it('refuses a retired key that is not 32 bytes', () => {
      expect(() => createVault(newKey, ['c2hvcnQ='])).toThrow('must be 32 bytes');
    });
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
