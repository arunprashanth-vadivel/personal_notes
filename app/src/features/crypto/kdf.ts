import { argon2id } from 'hash-wasm';
import { type Bytes, fromBase64, toBytes, utf8 } from './bytes';

/** Argon2id settings, stored in the manifest so every device derives the same key. */
export interface KdfParams {
  alg: 'argon2id';
  memoryKiB: number;
  iterations: number;
  parallelism: number;
  /** base64 salt, random per account */
  salt: string;
}

/** ~0.5–1 s on a mid-range phone. Tests pass much smaller values. */
export const DEFAULT_KDF: Omit<KdfParams, 'salt'> = {
  alg: 'argon2id',
  memoryKiB: 64 * 1024,
  iterations: 3,
  parallelism: 1,
};

export async function derivePassphraseKey(passphrase: string, p: KdfParams): Promise<Bytes> {
  const out = await argon2id({
    password: passphrase.normalize('NFKC'),
    salt: fromBase64(p.salt),
    parallelism: p.parallelism,
    iterations: p.iterations,
    memorySize: p.memoryKiB,
    hashLength: 32,
    outputType: 'binary',
  });
  return toBytes(out);
}

/** HKDF-SHA256: derives independent sub-keys from one secret (domain separation by `info`). */
export async function hkdf(ikm: Bytes, salt: Bytes, info: string, length = 32): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info: utf8.encode(info) },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

export function importAesKey(raw: Bytes): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
