import { type Bytes, fromBase64, randomBytes, toBase64, utf8 } from './bytes';
import { DEFAULT_KDF, type KdfParams, derivePassphraseKey, hkdf, importAesKey } from './kdf';
import { generateRecoveryKey, parseRecoveryKey } from './recoveryKey';

/**
 * The vault holds the random MASTER KEY, stored in Drive only in wrapped (encrypted) form:
 * once wrapped by the passphrase key (Argon2id) and once by the recovery key (HKDF).
 * See PLAN.md §10.2–10.5.
 */

export interface WrappedKey {
  /** base64 nonce */
  n: string;
  /** base64 ciphertext + GCM tag */
  c: string;
}

export interface Manifest {
  format: 'personal-notes/manifest';
  v: 1;
  kdf: KdfParams;
  /** base64 salt for deriving the recovery wrapping key */
  recoverySalt: string;
  byPassphrase: WrappedKey;
  byRecovery: WrappedKey;
  /** version of the data key derived from the master key (bumped on key rotation) */
  keyId: number;
  createdAt: number;
}

export class WrongSecretError extends Error {
  constructor(what: 'passphrase' | 'recovery key') {
    super(`That ${what} doesn't match.`);
    this.name = 'WrongSecretError';
  }
}

const MASTER_BYTES = 32;

async function wrap(wrappingKey: Bytes, secret: Bytes, purpose: string): Promise<WrappedKey> {
  const key = await importAesKey(wrappingKey);
  const n = randomBytes(12);
  const c = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: n, additionalData: utf8.encode(`pn/wrap/v1/${purpose}`) },
    key,
    secret,
  );
  return { n: toBase64(n), c: toBase64(new Uint8Array(c)) };
}

async function unwrap(wrappingKey: Bytes, w: WrappedKey, purpose: string): Promise<Bytes> {
  const key = await importAesKey(wrappingKey);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(w.n), additionalData: utf8.encode(`pn/wrap/v1/${purpose}`) },
    key,
    fromBase64(w.c),
  );
  return new Uint8Array(plain);
}

function recoveryWrappingKey(recovery: Bytes, manifestSalt: string): Promise<Bytes> {
  return hkdf(recovery, fromBase64(manifestSalt), 'pn/recovery/v1');
}

/** First-device setup: creates the master key, the recovery key and the manifest. */
export async function createVault(
  passphrase: string,
  kdf: Omit<KdfParams, 'salt'> = DEFAULT_KDF,
): Promise<{ manifest: Manifest; master: Bytes; recoveryKey: string }> {
  const master = randomBytes(MASTER_BYTES);
  const kdfParams: KdfParams = { ...kdf, salt: toBase64(randomBytes(16)) };
  const recoverySalt = toBase64(randomBytes(16));
  const recovery = generateRecoveryKey();

  const passKey = await derivePassphraseKey(passphrase, kdfParams);
  const manifest: Manifest = {
    format: 'personal-notes/manifest',
    v: 1,
    kdf: kdfParams,
    recoverySalt,
    byPassphrase: await wrap(passKey, master, 'passphrase'),
    byRecovery: await wrap(await recoveryWrappingKey(recovery.bytes, recoverySalt), master, 'recovery'),
    keyId: 1,
    createdAt: Date.now(),
  };
  return { manifest, master, recoveryKey: recovery.display };
}

export async function unlockWithPassphrase(manifest: Manifest, passphrase: string): Promise<Bytes> {
  const passKey = await derivePassphraseKey(passphrase, manifest.kdf);
  try {
    return await unwrap(passKey, manifest.byPassphrase, 'passphrase');
  } catch {
    throw new WrongSecretError('passphrase');
  }
}

export async function unlockWithRecoveryKey(manifest: Manifest, recoveryKey: string): Promise<Bytes> {
  const recovery = parseRecoveryKey(recoveryKey);
  try {
    return await unwrap(await recoveryWrappingKey(recovery, manifest.recoverySalt), manifest.byRecovery, 'recovery');
  } catch {
    throw new WrongSecretError('recovery key');
  }
}

/** Re-wraps the master key with a new passphrase. Nothing else changes or is re-uploaded. */
export async function changePassphrase(manifest: Manifest, master: Bytes, newPassphrase: string): Promise<Manifest> {
  const kdf: KdfParams = { ...manifest.kdf, salt: toBase64(randomBytes(16)) };
  const passKey = await derivePassphraseKey(newPassphrase, kdf);
  return { ...manifest, kdf, byPassphrase: await wrap(passKey, master, 'passphrase') };
}
