import * as Y from 'yjs';
import { type Keyring, open, seal } from '../crypto/envelope';
import type { CloudFile, CloudStore } from './cloud/types';
import type { LiveMessage, LiveRelay } from './live/types';

/** Origin tag for changes that came from another device, so they are never re-sent or re-uploaded. */
export const REMOTE_ORIGIN = Symbol('remote');

export interface SyncStatus {
  /** 'on' = live channel connected, 'off' = disconnected (Drive fallback), 'none' = no live channel */
  live: 'on' | 'off' | 'none';
  /** local edits not yet in this device's Drive copy */
  dirty: boolean;
  lastSavedAt?: number;
  lastRemoteAt?: number;
  /** time from "sent on the other device" to "merged here", for the last live change */
  lastLatencyMs?: number;
  errors: number;
}

export interface DocSyncOptions {
  doc: Y.Doc;
  docId: string;
  /** 'pg' = page, 'ws' = workspace (notebook tree) */
  kind: 'pg' | 'ws';
  deviceId: string;
  keyring: Keyring;
  cloud: CloudStore;
  relay?: LiveRelay;
  /** batch window for live sends (PLAN.md §9.4: ~50 ms) */
  liveDelayMs?: number;
  /** delay before writing the permanent Drive copy after edits (~30 s) */
  saveDelayMs?: number;
  /** Drive polling interval while the live channel is unavailable (~10 s) */
  pollMs?: number;
  onStatus?: (s: SyncStatus) => void;
  onError?: (e: unknown) => void;
  /** called with each sealed payload sent or received (used by the spike UI to show the ciphertext) */
  onSealed?: (sealed: Uint8Array) => void;
}

const FRAME_VERSION = 1;

/** Live frame: [version:1][sentAt:float64][Yjs update]. The whole frame is then sealed. */
function frame(update: Uint8Array): Uint8Array {
  const out = new Uint8Array(9 + update.length);
  out[0] = FRAME_VERSION;
  new DataView(out.buffer).setFloat64(1, Date.now());
  out.set(update, 9);
  return out;
}

function unframe(data: Uint8Array): { sentAt: number; update: Uint8Array } {
  if (data[0] !== FRAME_VERSION) throw new Error(`unknown live frame version ${data[0]}`);
  return { sentAt: new DataView(data.buffer, data.byteOffset).getFloat64(1), update: data.subarray(9) };
}

/**
 * Keeps one Yjs document in sync across devices (PLAN.md §9):
 * - every local change is sealed and sent on the live channel within ~50 ms;
 * - after edits, this device's full copy is sealed and saved to its own Drive file;
 * - remote changes (live or Drive) are merged and never trigger an upload (no ping-pong);
 * - if the live channel is unavailable, Drive is polled instead.
 */
export class DocSync {
  private readonly o: Required<Omit<DocSyncOptions, 'relay' | 'onStatus' | 'onError' | 'onSealed'>> &
    Pick<DocSyncOptions, 'relay' | 'onStatus' | 'onError' | 'onSealed'>;
  private pending: Uint8Array[] = [];
  private liveTimer?: ReturnType<typeof setTimeout>;
  private saveTimer?: ReturnType<typeof setTimeout>;
  private pollTimer?: ReturnType<typeof setInterval>;
  private unsubs: Array<() => void> = [];
  private mergedVersions = new Map<string, string>();
  private lastLiveId?: string;
  private inFlight = new Set<Promise<unknown>>();
  private stopped = false;
  readonly status: SyncStatus;

  constructor(opts: DocSyncOptions) {
    this.o = { liveDelayMs: 50, saveDelayMs: 30_000, pollMs: 10_000, ...opts };
    this.status = { live: opts.relay ? (opts.relay.isOnline() ? 'on' : 'off') : 'none', dirty: false, errors: 0 };
    this.o.doc.on('update', this.onLocalUpdate);
  }

  private get filePrefix() {
    return `${this.o.kind}.${this.o.docId}.`;
  }

  private emit() {
    this.o.onStatus?.({ ...this.status });
  }

  private fail(e: unknown) {
    this.status.errors++;
    this.emit();
    this.o.onError?.(e);
  }

  private track<T>(p: Promise<T>): Promise<T> {
    this.inFlight.add(p);
    void p.finally(() => this.inFlight.delete(p)).catch(() => {});
    return p;
  }

  /** Loads all device copies from Drive, then connects the live channel. */
  async start(): Promise<void> {
    await this.pull().catch((e) => this.fail(e));
    const relay = this.o.relay;
    if (relay) {
      this.unsubs.push(relay.subscribe(this.o.docId, (m) => void this.track(this.onLive(m)), this.lastLiveId));
      this.unsubs.push(
        relay.onStatus((online) => {
          this.status.live = online ? 'on' : 'off';
          this.updatePolling();
          this.emit();
        }),
      );
    }
    this.updatePolling();
    this.emit();
  }

  private updatePolling() {
    const needPoll = !this.o.relay || !this.o.relay.isOnline();
    if (needPoll && !this.pollTimer && !this.stopped) {
      this.pollTimer = setInterval(() => void this.track(this.pull().catch((e) => this.fail(e))), this.o.pollMs);
    } else if (!needPoll && this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = undefined;
    }
  }

  private onLocalUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === REMOTE_ORIGIN || this.stopped) return;
    this.status.dirty = true;
    if (this.o.relay) {
      this.pending.push(update);
      this.liveTimer ??= setTimeout(() => void this.track(this.flushLive()), this.o.liveDelayMs);
    }
    this.saveTimer ??= setTimeout(() => {
      this.saveTimer = undefined;
      void this.track(this.save().catch((e) => this.fail(e)));
    }, this.o.saveDelayMs);
    this.emit();
  };

  /** Sends batched local changes on the live channel now. */
  async flushLive(): Promise<void> {
    clearTimeout(this.liveTimer);
    this.liveTimer = undefined;
    if (!this.o.relay || this.pending.length === 0) return;
    const update = this.pending.length === 1 ? this.pending[0] : Y.mergeUpdates(this.pending);
    this.pending = [];
    try {
      const sealed = await seal(this.o.keyring, frame(update), { kind: 'live', docId: this.o.docId, deviceId: this.o.deviceId });
      this.o.onSealed?.(sealed);
      await this.o.relay.publish(this.o.docId, { deviceId: this.o.deviceId, payload: sealed });
    } catch (e) {
      this.fail(e);
    }
  }

  private async onLive(m: LiveMessage): Promise<void> {
    this.lastLiveId = m.id;
    if (m.deviceId === this.o.deviceId) return;
    this.o.onSealed?.(m.payload);
    try {
      const plain = await open(this.o.keyring, m.payload, { kind: 'live', docId: this.o.docId, deviceId: m.deviceId });
      const { sentAt, update } = unframe(plain);
      Y.applyUpdate(this.o.doc, update, REMOTE_ORIGIN);
      this.status.lastRemoteAt = Date.now();
      this.status.lastLatencyMs = Math.max(0, Date.now() - sentAt);
      this.emit();
    } catch (e) {
      this.fail(e);
    }
  }

  /** Writes this device's full copy to its own Drive file, if it has local edits. */
  async save(): Promise<void> {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (!this.status.dirty) return;
    this.status.dirty = false;
    const name = this.filePrefix + this.o.deviceId;
    try {
      const sealed = await seal(this.o.keyring, Y.encodeStateAsUpdate(this.o.doc), {
        kind: this.o.kind,
        docId: this.o.docId,
        deviceId: this.o.deviceId,
      });
      this.o.onSealed?.(sealed);
      const f = await this.o.cloud.write(name, sealed);
      this.mergedVersions.set(f.name, f.version);
      this.status.lastSavedAt = Date.now();
      this.emit();
    } catch (e) {
      this.status.dirty = true; // keep it; retry on the next save
      throw e;
    }
  }

  /** Downloads and merges any device copies that changed since they were last merged. */
  async pull(): Promise<number> {
    const files: CloudFile[] = await this.o.cloud.list(this.filePrefix);
    let merged = 0;
    for (const f of files) {
      if (this.mergedVersions.get(f.name) === f.version) continue;
      const deviceId = f.name.slice(this.filePrefix.length);
      const data = await this.o.cloud.read(f);
      const plain = await open(this.o.keyring, data, { kind: this.o.kind, docId: this.o.docId, deviceId });
      Y.applyUpdate(this.o.doc, plain, REMOTE_ORIGIN);
      this.mergedVersions.set(f.name, f.version);
      merged++;
    }
    if (merged > 0) {
      this.status.lastRemoteAt = Date.now();
      this.emit();
    }
    return merged;
  }

  /** "Sync now": send pending live changes, save the permanent copy, pull from Drive. */
  async syncNow(): Promise<void> {
    await this.flushLive();
    await this.save();
    await this.pull();
  }

  /** Resolves when all queued sends, saves and pulls have finished (used by tests). */
  async idle(): Promise<void> {
    while (this.inFlight.size) await Promise.allSettled([...this.inFlight]);
  }

  async stop(): Promise<void> {
    await this.flushLive();
    await this.save().catch((e) => this.fail(e));
    this.stopped = true;
    this.o.doc.off('update', this.onLocalUpdate);
    for (const u of this.unsubs) u();
    this.unsubs = [];
    clearInterval(this.pollTimer);
    this.pollTimer = undefined;
    await this.idle();
  }
}
