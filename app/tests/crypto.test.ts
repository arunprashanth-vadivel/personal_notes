import { describe, expect, it } from 'vitest';
import {
  InvalidRecoveryKeyError,
  Keyring,
  TamperedDataError,
  WrongSecretError,
  changePassphrase,
  createVault,
  formatRecoveryKey,
  fromUtf8,
  open,
  parseRecoveryKey,
  randomBytes,
  seal,
  unlockWithPassphrase,
  unlockWithRecoveryKey,
  utf8,
} from '../src/features/crypto';

// Small Argon2 settings keep tests fast; the app uses DEFAULT_KDF (64 MiB, 3 passes).
const FAST_KDF = { alg: 'argon2id' as const, memoryKiB: 1024, iterations: 1, parallelism: 1 };
const ctx = { kind: 'pg', docId: 'doc-1', deviceId: 'laptop' };

describe('vault: master key, passphrase and recovery key', () => {
  it('unlocks with the passphrase and with the recovery key, giving the same master key', async () => {
    const { manifest, master, recoveryKey } = await createVault('correct horse battery staple', FAST_KDF);
    expect(recoveryKey).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(await unlockWithPassphrase(manifest, 'correct horse battery staple')).toEqual(master);
    expect(await unlockWithRecoveryKey(manifest, recoveryKey)).toEqual(master);
  });

  it('rejects a wrong passphrase or recovery key', async () => {
    const { manifest } = await createVault('right one', FAST_KDF);
    await expect(unlockWithPassphrase(manifest, 'wrong one')).rejects.toBeInstanceOf(WrongSecretError);
    const other = formatRecoveryKey(randomBytes(20));
    await expect(unlockWithRecoveryKey(manifest, other)).rejects.toBeInstanceOf(WrongSecretError);
  });

  it('never stores the master key or passphrase in plain form in the manifest', async () => {
    const { manifest, master } = await createVault('my secret phrase', FAST_KDF);
    const json = JSON.stringify(manifest);
    expect(json).not.toContain('my secret phrase');
    expect(json).not.toContain(Buffer.from(master).toString('base64'));
  });

  it('changing the passphrase keeps the master key and invalidates the old passphrase', async () => {
    const { manifest, master, recoveryKey } = await createVault('old phrase', FAST_KDF);
    const updated = await changePassphrase(manifest, master, 'new phrase');
    expect(await unlockWithPassphrase(updated, 'new phrase')).toEqual(master);
    await expect(unlockWithPassphrase(updated, 'old phrase')).rejects.toBeInstanceOf(WrongSecretError);
    expect(await unlockWithRecoveryKey(updated, recoveryKey)).toEqual(master);
  });
});

describe('recovery key format', () => {
  it('round-trips and forgives common typing mistakes', () => {
    const bytes = randomBytes(20);
    const shown = formatRecoveryKey(bytes);
    expect(parseRecoveryKey(shown)).toEqual(bytes);
    const sloppy = shown.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l');
    expect(parseRecoveryKey(sloppy)).toEqual(bytes);
  });

  it('rejects keys of the wrong length or with invalid characters', () => {
    expect(() => parseRecoveryKey('ABCD-EFGH')).toThrow(InvalidRecoveryKeyError);
    expect(() => parseRecoveryKey('U'.repeat(32))).toThrow(InvalidRecoveryKeyError);
  });
});

describe('sealed envelopes (every file and live message)', () => {
  async function ring() {
    const { master, manifest } = await createVault('pw', FAST_KDF);
    return Keyring.fromMaster(master, manifest.keyId);
  }

  it('round-trips small and large (compressed) data', async () => {
    const k = await ring();
    for (const text of ['hi', 'Buy milk. '.repeat(500)]) {
      const sealed = await seal(k, utf8.encode(text), ctx);
      expect(fromUtf8.decode(await open(k, sealed, ctx))).toBe(text);
    }
    const big = await seal(k, utf8.encode('Buy milk. '.repeat(500)), ctx);
    expect(big.length).toBeLessThan(500); // deflate kicked in
  });

  it('ciphertext does not reveal the text, and the same text encrypts differently each time', async () => {
    const k = await ring();
    const a = await seal(k, utf8.encode('Meeting notes: secret project'), ctx);
    const b = await seal(k, utf8.encode('Meeting notes: secret project'), ctx);
    expect(Buffer.from(a).toString('latin1')).not.toContain('secret');
    expect(a).not.toEqual(b);
  });

  it('detects tampering, a wrong key, and a file moved to another document or device', async () => {
    const k = await ring();
    const sealed = await seal(k, utf8.encode('original'), ctx);

    const flipped = sealed.slice();
    flipped[flipped.length - 5] ^= 1;
    await expect(open(k, flipped, ctx)).rejects.toBeInstanceOf(TamperedDataError);

    await expect(open(await ring(), sealed, ctx)).rejects.toBeInstanceOf(TamperedDataError);
    await expect(open(k, sealed, { ...ctx, docId: 'doc-2' })).rejects.toBeInstanceOf(TamperedDataError);
    await expect(open(k, sealed, { ...ctx, deviceId: 'phone' })).rejects.toBeInstanceOf(TamperedDataError);
    await expect(open(k, sealed, { ...ctx, kind: 'ws' })).rejects.toBeInstanceOf(TamperedDataError);
  });
});
