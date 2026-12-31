import type { LiveMessage, LiveRelay } from './types';

/**
 * In-memory stand-in for Firebase, for tests. Like Firebase it keeps message history,
 * queues writes while a client is offline and catches the client up when it reconnects.
 */
export class MemoryRelayHub {
  private history = new Map<string, LiveMessage[]>();
  private seq = 0;
  private clients = new Set<MemoryRelay>();

  createClient(): MemoryRelay {
    const c = new MemoryRelay(this);
    this.clients.add(c);
    return c;
  }

  /** @internal */
  append(docId: string, deviceId: string, payload: Uint8Array): void {
    const msg: LiveMessage = { id: String(++this.seq).padStart(12, '0'), deviceId, payload };
    const list = this.history.get(docId) ?? [];
    list.push(msg);
    this.history.set(docId, list);
    for (const c of this.clients) c.deliver(docId);
  }

  /** @internal */
  since(docId: string, afterId?: string): LiveMessage[] {
    const list = this.history.get(docId) ?? [];
    return afterId ? list.filter((m) => m.id > afterId) : list.slice();
  }

  messageCount(docId: string): number {
    return this.history.get(docId)?.length ?? 0;
  }
}

export class MemoryRelay implements LiveRelay {
  private online = true;
  private outbox: Array<{ docId: string; deviceId: string; payload: Uint8Array }> = [];
  private subs = new Map<string, Set<{ cb: (m: LiveMessage) => void; lastId?: string }>>();
  private statusCbs = new Set<(online: boolean) => void>();

  constructor(private hub: MemoryRelayHub) {}

  async publish(docId: string, msg: { deviceId: string; payload: Uint8Array }): Promise<void> {
    if (!this.online) {
      this.outbox.push({ docId, ...msg });
      return;
    }
    this.hub.append(docId, msg.deviceId, msg.payload);
  }

  subscribe(docId: string, onMessage: (m: LiveMessage) => void, afterId?: string): () => void {
    const entry = { cb: onMessage, lastId: afterId };
    const set = this.subs.get(docId) ?? new Set();
    set.add(entry);
    this.subs.set(docId, set);
    queueMicrotask(() => this.deliver(docId));
    return () => set.delete(entry);
  }

  isOnline(): boolean {
    return this.online;
  }

  onStatus(cb: (online: boolean) => void): () => void {
    this.statusCbs.add(cb);
    return () => this.statusCbs.delete(cb);
  }

  /** Simulates losing / regaining the connection. */
  setOnline(online: boolean): void {
    if (this.online === online) return;
    this.online = online;
    if (online) {
      const queued = this.outbox;
      this.outbox = [];
      for (const m of queued) this.hub.append(m.docId, m.deviceId, m.payload);
      for (const docId of this.subs.keys()) this.deliver(docId);
    }
    for (const cb of this.statusCbs) cb(online);
  }

  /** @internal */
  deliver(docId: string): void {
    if (!this.online) return;
    for (const s of this.subs.get(docId) ?? []) {
      for (const m of this.hub.since(docId, s.lastId)) {
        s.lastId = m.id;
        s.cb(m);
      }
    }
  }
}
