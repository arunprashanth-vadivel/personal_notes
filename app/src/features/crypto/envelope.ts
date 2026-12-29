import { deflateSync, inflateSync } from 'fflate';
import { type Bytes, concat, randomBytes, toBytes, utf8 } from './bytes';
import { hkdf, importAesKey } from './kdf';

/**
 * Sealed envelope format (v1), used for every file in Drive and every live message:
 *
 *   offset  size  field
 *   0       2     magic "PN"
 *   2       1     format version (1)
 *   3       1     flags (bit 0 = deflate-compressed)
 *   4       4     key id (uint32, big-endian)
 *   8       12    AES-GCM nonce (random per message)
 *   20      …     ciphertext + 16-byte GCM tag
 *
 * The authenticated data is the 20-byte header plus the context (kind, document id,
 * device id), so a file can't be renamed, swapped or tampered with undetected (§10.4).
 */

const HEADER_LEN = 20;
const VERSION = 1;
const FLAG_DEFLATE = 1;

export interface SealContext {
  /** e.g. 'live' (a live-channel change), 'pg' (page copy), 'ws' (workspace copy) */
  kind: string;
  docId: string;
  /** the device that wrote the data */
  deviceId: string;
}

export class TamperedDataError extends Error {
  constructor(reason: string) {
    super(`Could not decrypt: ${reason}`);
    this.name = 'TamperedDataError';
  }
}

const contextBytes = (c: SealContext) => utf8.encode(`${c.kind}\u0000${c.docId}\u0000${c.deviceId}`);

/** Holds the data keys derived from the master key, by key id. */
export class Keyring {
  private keys = new Map<number, CryptoKey>();
  private constructor(public readonly currentId: number) {}

  static async fromMaster(master: Bytes, keyId: number): Promise<Keyring> {
    const ring = new Keyring(keyId);
    const raw = await hkdf(master, new Uint8Array(0), `pn/data/v1/${keyId}`);
    ring.keys.set(keyId, await importAesKey(raw));
    return ring;
  }

  get current(): CryptoKey {
    return this.keys.get(this.currentId)!;
  }

  get(id: number): CryptoKey | undefined {
    return this.keys.get(id);
  }
}

export async function seal(ring: Keyring, plaintext: Uint8Array, ctx: SealContext): Promise<Bytes> {
  let body = toBytes(plaintext);
  let flags = 0;
  if (body.length > 64) {
    const z = deflateSync(body, { level: 6 });
    if (z.length < body.length) {
      body = toBytes(z);
      flags |= FLAG_DEFLATE;
    }
  }
  const header = new Uint8Array(HEADER_LEN);
  header[0] = 0x50; // P
  header[1] = 0x4e; // N
  header[2] = VERSION;
  header[3] = flags;
  new DataView(header.buffer).setUint32(4, ring.currentId);
  const nonce = randomBytes(12);
  header.set(nonce, 8);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: concat(header, contextBytes(ctx)) },
    ring.current,
    body,
  );
  return concat(header, new Uint8Array(ct));
}

export async function open(ring: Keyring, sealed: Uint8Array, ctx: SealContext): Promise<Bytes> {
  const data = toBytes(sealed);
  if (data.length < HEADER_LEN + 16 || data[0] !== 0x50 || data[1] !== 0x4e) {
    throw new TamperedDataError('not a Personal Notes envelope');
  }
  if (data[2] !== VERSION) throw new TamperedDataError(`unsupported format version ${data[2]}`);
  const header = data.subarray(0, HEADER_LEN);
  const keyId = new DataView(data.buffer, data.byteOffset).getUint32(4);
  const key = ring.get(keyId);
  if (!key) throw new TamperedDataError(`unknown key ${keyId}`);
  let body: Bytes;
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: data.slice(8, 20), additionalData: concat(header, contextBytes(ctx)) },
      key,
      data.slice(HEADER_LEN),
    );
    body = new Uint8Array(plain);
  } catch {
    throw new TamperedDataError('wrong key, wrong context or modified data');
  }
  return data[3] & FLAG_DEFLATE ? toBytes(inflateSync(body)) : body;
}
