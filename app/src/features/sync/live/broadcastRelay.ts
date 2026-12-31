import type { LiveMessage, LiveRelay } from './types';

/**
 * Live channel between browser tabs on the same computer (BroadcastChannel). Used by the
 * Phase 0 spike's "local demo" so instant encrypted sync can be tried with zero setup.
 * It has no history: a tab only receives changes made while it is open (the cloud copy
 * covers the rest, exactly like the real fallback path).
 */
export class BroadcastRelay implements LiveRelay {
  private channels = new Map<string, BroadcastChannel>();
  private online = true;
  private statusCbs = new Set<(online: boolean) => void>();
  private seq = 0;

  constructor(private namespace = 'pn-live') {}

  private channel(docId: string): BroadcastChannel {
    let ch = this.channels.get(docId);
    if (!ch) {
      ch = new BroadcastChannel(`${this.namespace}:${docId}`);
      this.channels.set(docId, ch);
    }
    return ch;
  }

  async publish(docId: string, msg: { deviceId: string; payload: Uint8Array }): Promise<void> {
    if (!this.online) return; // the demo's "live channel off" switch drops messages
    this.channel(docId).postMessage({ deviceId: msg.deviceId, payload: msg.payload });
  }

  subscribe(docId: string, onMessage: (m: LiveMessage) => void): () => void {
    const ch = this.channel(docId);
    const handler = (e: MessageEvent) => {
      if (!this.online) return;
      onMessage({ id: String(++this.seq), deviceId: e.data.deviceId, payload: new Uint8Array(e.data.payload) });
    };
    ch.addEventListener('message', handler);
    return () => ch.removeEventListener('message', handler);
  }

  isOnline(): boolean {
    return this.online;
  }

  onStatus(cb: (online: boolean) => void): () => void {
    this.statusCbs.add(cb);
    return () => this.statusCbs.delete(cb);
  }

  setOnline(online: boolean): void {
    this.online = online;
    for (const cb of this.statusCbs) cb(online);
  }
}
