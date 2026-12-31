import { type Bytes, randomBytes } from './bytes';

/**
 * Recovery key: 160 random bits shown as 8 groups of 4 Crockford base32 characters,
 * e.g. `7KQ4-M2XD-9PTA-HV3C-R8WN-5FJE-LZ6B-Q2MS`. Crockford's alphabet has no I, L, O or U,
 * so common misreadings (O↔0, I/L↔1) are corrected when parsing.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const KEY_BYTES = 20;
const KEY_CHARS = 32;

export class InvalidRecoveryKeyError extends Error {
  constructor() {
    super('That recovery key is not in the right format. It should be 32 letters and digits.');
    this.name = 'InvalidRecoveryKeyError';
  }
}

export function generateRecoveryKey(): { bytes: Bytes; display: string } {
  const bytes = randomBytes(KEY_BYTES);
  return { bytes, display: formatRecoveryKey(bytes) };
}

export function formatRecoveryKey(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = ((value << 8) | byte) & 0xffff; // only the lowest `bits` (≤ 12) matter
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out.match(/.{1,4}/g)!.join('-');
}

export function parseRecoveryKey(input: string): Bytes {
  const clean = input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (clean.length !== KEY_CHARS) throw new InvalidRecoveryKeyError();
  const out = new Uint8Array(KEY_BYTES);
  let bits = 0;
  let value = 0;
  let idx = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new InvalidRecoveryKeyError();
    value = ((value << 5) | v) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out[idx++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return out;
}
