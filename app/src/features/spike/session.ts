import * as Y from 'yjs';
import {
  type Bytes,
  DEFAULT_KDF,
  Keyring,
  type Manifest,
  createVault,
  fromUtf8,
  randomId,
  unlockWithPassphrase,
  utf8,
} from '../crypto';
import { DocSync, type SyncStatus } from '../sync/engine';
import { LocalStorageCloud } from '../sync/cloud/localStorageCloud';
import type { CloudStore } from '../sync/cloud/types';
import { BroadcastRelay } from '../sync/live/broadcastRelay';
import type { GoogleAccount } from '../auth/googleWeb';
export { signInWithGoogle, createGoogleVault, unlockGoogleVault, type GoogleAccount } from '../auth/googleWeb';

/**
 * Phase 0 spike wiring (PLAN.md §14): one shared text document, synced instantly over an
 * encrypted live channel with an encrypted permanent copy. Two modes:
 *  - local: two browser tabs, BroadcastChannel + localStorage (no setup at all)
 *  - google: Google Drive appDataFolder only (after setup; PLAN.md §9 Drive-only)
 */

export const SPIKE_DOC_ID = 'spike-page';
const MANIFEST_NAME = 'manifest';

export interface SpikeSession {
  mode: 'local' | 'google';
  deviceId: string;
  doc: Y.Doc;
  sync: DocSync;
  setLiveEnabled(on: boolean): void;
  stop(): Promise<void>;
}

export interface SessionCallbacks {
  onStatus: (s: SyncStatus) => void;
  onSealed: (sealed: Uint8Array) => void;
  onError: (e: unknown) => void;
}

function deviceId(storage: Storage, prefix: string): string {
  let id = storage.getItem('pn-device-id');
  if (!id) {
    id = `${prefix}-${randomId(6)}`;
    storage.setItem('pn-device-id', id);
  }
  return id;
}

async function readManifest(cloud: CloudStore): Promise<Manifest | null> {
  const f = (await cloud.list(MANIFEST_NAME)).find((x) => x.name === MANIFEST_NAME);
  return f ? (JSON.parse(fromUtf8.decode(await cloud.read(f))) as Manifest) : null;
}

async function startSync(
  mode: SpikeSession['mode'],
  device: string,
  master: Bytes,
  manifest: Manifest,
  cloud: CloudStore,
  relay: BroadcastRelay | undefined,
  cb: SessionCallbacks,
  setLive: (on: boolean) => void,
): Promise<SpikeSession> {
  const keyring = await Keyring.fromMaster(master, manifest.keyId);
  const doc = new Y.Doc();
  const sync = new DocSync({
    doc, docId: SPIKE_DOC_ID, kind: 'pg', deviceId: device, keyring, cloud, relay,
    saveDelayMs: mode === 'local' ? 3000 : 2_000,
    pollMs: mode === 'local' ? 2000 : 5_000,
    onStatus: cb.onStatus, onSealed: cb.onSealed, onError: cb.onError,
  });
  await sync.start();
  return {
    mode, deviceId: device, doc, sync,
    setLiveEnabled: setLive,
    stop: () => sync.stop(),
  };
}

// ── Local demo ─────────────────────────────────────────────────────────────────────

export async function startLocalDemo(cb: SessionCallbacks): Promise<SpikeSession & { kdfMs: number }> {
  const cloud = new LocalStorageCloud('pn-demo-cloud');
  const passphrase = 'local demo passphrase';
  const t0 = performance.now();
  // A cross-tab lock stops two tabs from creating two different vaults at the same moment.
  const { manifest, master } = await navigator.locks.request('pn-demo-vault', async () => {
    const existing = await readManifest(cloud);
    if (existing) return { manifest: existing, master: await unlockWithPassphrase(existing, passphrase) };
    const v = await createVault(passphrase, DEFAULT_KDF);
    await cloud.write(MANIFEST_NAME, utf8.encode(JSON.stringify(v.manifest)));
    return { manifest: v.manifest, master: v.master };
  });
  const kdfMs = Math.round(performance.now() - t0);
  const relay = new BroadcastRelay('pn-demo-live');
  const session = await startSync('local', deviceId(sessionStorage, 'tab'), master, manifest, cloud, relay, cb, (on) =>
    relay.setOnline(on),
  );
  return { ...session, kdfMs };
}

// ── Google (Drive only) ───────────────────────────────────────────────────────────

export async function startGoogleSession(account: GoogleAccount, master: Bytes, cb: SessionCallbacks): Promise<SpikeSession> {
  return startSync('google', deviceId(localStorage, 'dev'), master, account.manifest!, account.cloud, undefined, cb, () => {});
}
