import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** A secret encrypted with its own data key, which is itself encrypted with the master key. */
export type Sealed = {
  version: 1;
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
};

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

/**
 * Envelope encryption with AES-256-GCM (ADR-040). The master key comes from `KEY_ENCRYPTION_KEY`
 * and never leaves this module; errors never contain secrets.
 */
export function createVault(masterKeyBase64: string): Vault {
  const master = Buffer.from(masterKeyBase64, 'base64');
  if (master.length !== 32) throw new Error('KEY_ENCRYPTION_KEY must be 32 bytes');
  return {
    seal(secret, context = '') {
      const aad = Buffer.from(context, 'utf8');
      const dataKey = randomBytes(32);
      const wrapped = encrypt(master, dataKey, aad);
      const sealed = encrypt(dataKey, Buffer.from(secret, 'utf8'), aad);
      dataKey.fill(0);
      return {
        version: 1,
        wrappedKey: Buffer.concat([wrapped.iv, wrapped.ciphertext, wrapped.tag]).toString('base64'),
        iv: sealed.iv.toString('base64'),
        ciphertext: sealed.ciphertext.toString('base64'),
        tag: sealed.tag.toString('base64'),
      };
    },
    open(sealed, context = '') {
      const aad = Buffer.from(context, 'utf8');
      try {
        const wrapped = Buffer.from(sealed.wrappedKey, 'base64');
        const dataKey = decrypt(
          master,
          wrapped.subarray(0, 12),
          wrapped.subarray(12, 44),
          wrapped.subarray(44),
          aad,
        );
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
  };
}
