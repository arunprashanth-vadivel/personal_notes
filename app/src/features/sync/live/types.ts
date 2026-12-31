/**
 * The LIVE channel (PLAN.md §9.1): relays small encrypted changes between devices in
 * ~0.1–0.5 s. Implementations: Firebase Realtime Database (real), BroadcastChannel
 * (two-tab demo) and an in-memory hub (tests). Payloads are always sealed envelopes.
 */
export interface LiveMessage {
  /** relay-assigned, increasing id (Firebase push id) */
  id: string;
  deviceId: string;
  payload: Uint8Array;
}

export interface LiveRelay {
  publish(docId: string, msg: { deviceId: string; payload: Uint8Array }): Promise<void>;
  /** Delivers messages after `afterId` (or all retained ones), then new ones as they arrive. */
  subscribe(docId: string, onMessage: (m: LiveMessage) => void, afterId?: string): () => void;
  isOnline(): boolean;
  onStatus(cb: (online: boolean) => void): () => void;
}
