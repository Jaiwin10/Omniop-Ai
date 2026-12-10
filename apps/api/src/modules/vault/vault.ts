import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** A secret encrypted with its own data key, which is itself encrypted with the master key. */
export type Sealed = {
  version: 1;
  /**
   * Which master key wrapped the data key: a one-way fingerprint, never the key. Absent on
   * secrets sealed before rotation existed; those are tried against every known key.
   */
  keyId?: string;
  /** The data key, encrypted with the master key: IV (12 bytes) | ciphertext (32) | tag (16). */
  wrappedKey: string;
  iv: string;
  ciphertext: string;
  tag: string;
};

export type Vault = {
  /** `context` (e.g. workspace and provider) is bound to the ciphertext: opening elsewhere fails. */
  seal(secret: string, context?: string): Sealed;
  open(sealed: Sealed, context?: string): string;
  /** True when the secret was wrapped by a retired key (or before key ids existed). */
  needsRewrap(sealed: Sealed): boolean;
  /** Wraps the same data key under the current master key; the secret's ciphertext is unchanged. */
  rewrap(sealed: Sealed, context?: string): Sealed;
};

/** A stable, non-reversible id for a master key, so sealed rows say which key opens them. */
export function keyIdOf(masterKeyBase64: string): string {
  return createHash('sha256')
    .update('omniop:key-encryption-key-id:v1\0')
    .update(Buffer.from(masterKeyBase64, 'base64'))
    .digest('hex')
    .slice(0, 16);
}

const ALGORITHM = 'aes-256-gcm';
const failure = () => new Error('sealed secret could not be opened');

function encrypt(key: Buffer, plain: Buffer, aad: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return { iv, ciphertext, tag: cipher.getAuthTag() };
}

function decrypt(key: Buffer, iv: Buffer, ciphertext: Buffer, tag: Buffer, aad: Buffer) {
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

const toMaster = (base64: string) => {
  const key = Buffer.from(base64, 'base64');
  if (key.length !== 32) throw new Error('KEY_ENCRYPTION_KEY must be 32 bytes');
  return key;
};

/**
 * Envelope encryption with AES-256-GCM (ADR-040). The master key comes from `KEY_ENCRYPTION_KEY`
 * and never leaves this module; errors never contain secrets. Retired master keys
 * (`KEY_ENCRYPTION_KEY_PREVIOUS`) only open and re-wrap older secrets; new ones always use the
 * current key (ADR-044).
 */
export function createVault(masterKeyBase64: string, previousBase64: string[] = []): Vault {
  const current = { id: keyIdOf(masterKeyBase64), key: toMaster(masterKeyBase64) };
  const known = [current, ...previousBase64.map((k) => ({ id: keyIdOf(k), key: toMaster(k) }))];

  const wrapDataKey = (dataKey: Buffer, aad: Buffer) => {
    const wrapped = encrypt(current.key, dataKey, aad);
    return Buffer.concat([wrapped.iv, wrapped.ciphertext, wrapped.tag]).toString('base64');
  };

  /** The data key, from whichever known master key wrapped it; GCM rejects a wrong one. */
  const unwrapDataKey = (sealed: Sealed, aad: Buffer): Buffer => {
    const wrapped = Buffer.from(sealed.wrappedKey, 'base64');
    const candidates = sealed.keyId ? known.filter((k) => k.id === sealed.keyId) : known;
    for (const candidate of candidates) {
      try {
        return decrypt(
          candidate.key,
          wrapped.subarray(0, 12),
          wrapped.subarray(12, 44),
          wrapped.subarray(44),
          aad,
        );
      } catch {
        // try the next known key
      }
    }
    throw failure();
  };

  return {
    seal(secret, context = '') {
      const aad = Buffer.from(context, 'utf8');
      const dataKey = randomBytes(32);
      const wrappedKey = wrapDataKey(dataKey, aad);
      const sealed = encrypt(dataKey, Buffer.from(secret, 'utf8'), aad);
      dataKey.fill(0);
      return {
        version: 1,
        keyId: current.id,
        wrappedKey,
        iv: sealed.iv.toString('base64'),
        ciphertext: sealed.ciphertext.toString('base64'),
        tag: sealed.tag.toString('base64'),
      };
    },
    open(sealed, context = '') {
      const aad = Buffer.from(context, 'utf8');
      try {
        const dataKey = unwrapDataKey(sealed, aad);
        const plain = decrypt(
          dataKey,
          Buffer.from(sealed.iv, 'base64'),
          Buffer.from(sealed.ciphertext, 'base64'),
          Buffer.from(sealed.tag, 'base64'),
          aad,
        );
        dataKey.fill(0);
        return plain.toString('utf8');
      } catch {
        throw failure();
      }
    },
    needsRewrap(sealed) {
      return sealed.keyId !== current.id;
    },
    rewrap(sealed, context = '') {
      const aad = Buffer.from(context, 'utf8');
      const dataKey = unwrapDataKey(sealed, aad);
      const wrappedKey = wrapDataKey(dataKey, aad);
      dataKey.fill(0);
      return { ...sealed, keyId: current.id, wrappedKey };
    },
  };
}
