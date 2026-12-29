import * as Y from 'yjs';
import { DEFAULT_KDF, Keyring, type Manifest, createVault, fromUtf8, randomId, unlockWithPassphrase, utf8 } from '../crypto';
import { DocSync, REMOTE_ORIGIN, type SyncStatus } from '../sync/engine';
import { LocalStorageCloud } from '../sync/cloud/localStorageCloud';
import type { CloudStore } from '../sync/cloud/types';
import { BroadcastRelay } from '../sync/live/broadcastRelay';
import type { LiveRelay } from '../sync/live/types';
import type { GoogleAuth } from '../auth/googleWeb';
import { WORKSPACE_DOC_ID, Workspace } from '../notebooks/workspace';
import { initPageDoc } from '../notebooks/page';

/**
 * One signed-in, unlocked session of the app: the vault key, the stores, the workspace
 * document (always synced) and the page documents that are open (synced while open).
 *
 * Two modes:
 *  - local: browser tabs on this computer (BroadcastChannel + localStorage), no setup
 *  - google: Google Drive appDataFolder only (PLAN.md §9, Drive-only). Each device saves
 *    its own encrypted copy a couple of seconds after an edit and checks for the other
 *    devices' copies every few seconds.
 */

const MANIFEST_NAME = 'manifest';
/** Pages kept open (and syncing) after you switch away, so going back is instant. */
const KEEP_OPEN = 4;
/** How often editing a page refreshes its "edited …" time in the workspace. */
const TOUCH_EVERY_MS = 30_000;

export interface OpenPage {
  pageId: string;
  doc: Y.Doc;
  sync: DocSync;
}

export interface SessionOptions {
  mode: 'local' | 'google';
  deviceId: string;
  keyring: Keyring;
  cloud: CloudStore;
  /** the instant channel; none in Google mode (Drive-only: changes travel through Drive) */
  relay?: LiveRelay;
  setLiveEnabled?: (on: boolean) => void;
  /** Google mode: the sign-in, so the screen can offer "Reconnect" when it runs out */
  googleAuth?: GoogleAuth;
  email?: string | null;
  dispose?: () => void;
  /** local mode saves and polls much more often, so the two-tab demo feels like the real thing */
  saveDelayMs: number;
  pollMs: number;
}

export class AppSession {
  readonly workspace: Workspace;
  private readonly wsSync: DocSync;
  private pages = new Map<string, OpenPage>();
  private lastTouch = new Map<string, number>();
  private statusCbs = new Set<(s: SyncStatus) => void>();
  private errorCbs = new Set<(e: unknown) => void>();
  status: SyncStatus;

  constructor(private readonly o: SessionOptions) {
    const doc = new Y.Doc();
    this.workspace = new Workspace(doc);
    this.wsSync = this.makeSync(doc, 'ws', WORKSPACE_DOC_ID);
    this.status = { ...this.wsSync.status };
  }

  get mode() {
    return this.o.mode;
  }

  get deviceId() {
    return this.o.deviceId;
  }

  get googleAuth() {
    return this.o.googleAuth;
  }

  get email() {
    return this.o.email ?? null;
  }

  private makeSync(doc: Y.Doc, kind: 'ws' | 'pg', docId: string): DocSync {
    return new DocSync({
      doc, docId, kind,
      deviceId: this.o.deviceId,
      keyring: this.o.keyring,
      cloud: this.o.cloud,
      relay: this.o.relay,
      saveDelayMs: this.o.saveDelayMs,
      pollMs: this.o.pollMs,
      onStatus: kind === 'ws' ? (s) => this.setStatus(s) : undefined,
      onError: (e) => this.errorCbs.forEach((cb) => cb(e)),
    });
  }

  private setStatus(s: SyncStatus) {
    this.status = s;
    this.statusCbs.forEach((cb) => cb(s));
  }

  onStatus(cb: (s: SyncStatus) => void): () => void {
    this.statusCbs.add(cb);
    return () => this.statusCbs.delete(cb);
  }

  onError(cb: (e: unknown) => void): () => void {
    this.errorCbs.add(cb);
    return () => this.errorCbs.delete(cb);
  }

  /** Loads the workspace from the cloud, connects the live channel, and seeds a first notebook if there is none. */
  async start(seed: (ws: Workspace) => Promise<void> | void = (ws) => this.seedIfEmpty(ws)): Promise<void> {
    await this.wsSync.start();
    await seed(this.workspace);
  }

  private async seedIfEmpty(ws: Workspace) {
    const run = async () => {
      await this.wsSync.pull().catch(() => 0);
      if (!ws.isEmpty()) return;
      const { sectionId } = ws.createNotebook('My notebook');
      const pageId = ws.createPage(sectionId, 'Welcome');
      await this.createPageContent(pageId, WELCOME_TEXT);
      await this.wsSync.syncNow();
    };
    // In local mode several tabs can start at the same moment: only one may seed.
    if (this.o.mode === 'local' && typeof navigator !== 'undefined' && navigator.locks) {
      await navigator.locks.request('pn-app-seed', run);
    } else {
      await run();
    }
  }

  /** Creates a page in the workspace and gives it its first text box (this device only). */
  async createPage(sectionId: string, title = ''): Promise<string> {
    const pageId = this.workspace.createPage(sectionId, title);
    await this.createPageContent(pageId);
    return pageId;
  }

  private async createPageContent(pageId: string, paragraphs: string[] = []) {
    const page = await this.openPage(pageId);
    page.doc.transact(() => {
      initPageDoc(page.doc);
      if (paragraphs.length) {
        const frag = (page.doc.getMap('items').get('first') as Y.Map<unknown>).get('content') as Y.XmlFragment;
        frag.insert(
          0,
          paragraphs.map((p) => {
            const el = new Y.XmlElement('paragraph');
            el.insert(0, [new Y.XmlText(p)]);
            return el;
          }),
        );
      }
    });
    // Save the new page right away, so another device can open it even if this one goes offline.
    await page.sync.syncNow().catch((e) => this.errorCbs.forEach((cb) => cb(e)));
  }

  /** Opens a page document (or returns it if open) and starts syncing it. */
  async openPage(pageId: string): Promise<OpenPage> {
    const open = this.pages.get(pageId);
    if (open) {
      // most recently used goes last
      this.pages.delete(pageId);
      this.pages.set(pageId, open);
      return open;
    }
    const doc = new Y.Doc();
    const sync = this.makeSync(doc, 'pg', pageId);
    const page: OpenPage = { pageId, doc, sync };
    this.pages.set(pageId, page);
    doc.on('update', (_u: Uint8Array, origin: unknown) => {
      if (origin === REMOTE_ORIGIN) return; // changes from other devices don't count as edits here
      const last = this.lastTouch.get(pageId) ?? 0;
      if (Date.now() - last > TOUCH_EVERY_MS && this.workspace.get('page', pageId)) {
        this.lastTouch.set(pageId, Date.now());
        this.workspace.touchPage(pageId);
      }
    });
    await sync.start();
    void this.closeExtraPages();
    return page;
  }

  private async closeExtraPages() {
    while (this.pages.size > KEEP_OPEN) {
      const [oldest] = this.pages.keys();
      const page = this.pages.get(oldest)!;
      this.pages.delete(oldest);
      await page.sync.stop().catch(() => {});
      page.doc.destroy();
    }
  }

  /** Removes trashed items for good, including the cloud copies of their pages. */
  async purge(kind: 'notebook' | 'section' | 'page', id: string): Promise<void> {
    const pageIds = this.workspace.purge(kind, id);
    for (const pageId of pageIds) {
      const open = this.pages.get(pageId);
      if (open) {
        this.pages.delete(pageId);
        await open.sync.stop().catch(() => {});
        open.doc.destroy();
      }
      const files = await this.o.cloud.list(`pg.${pageId}.`).catch(() => []);
      for (const f of files) await this.o.cloud.remove(f).catch(() => {});
    }
  }

  setLiveEnabled(on: boolean) {
    this.o.setLiveEnabled?.(on);
  }

  /** "Sync now": every open document sends, saves and pulls. */
  async syncNow(): Promise<void> {
    await Promise.all([this.wsSync.syncNow(), ...[...this.pages.values()].map((p) => p.sync.syncNow())]);
  }

  async stop(): Promise<void> {
    await Promise.all([...this.pages.values()].map((p) => p.sync.stop()));
    this.pages.clear();
    await this.wsSync.stop();
    this.o.dispose?.();
  }
}

const WELCOME_TEXT = [
  'Welcome to Personal Notes. Everything you write here is encrypted on this device before it is synced.',
  'Make notebooks and sections in the sidebar, and pages in the list next to it. Pages sync to your other devices in under a second.',
];

// ── starting a session ────────────────────────────────────────────────────────────────

let claimedLocalId: Promise<string> | undefined;

/**
 * The device id for the local demo. Each open tab must be its own "device", but the same
 * id should come back when the app is reopened: on the phone every launch is a fresh tab,
 * and a new id per launch would leave another full copy of the notes in storage each time.
 * So a tab claims the lowest free slot (tab-1, tab-2, …) with a Web Lock that it holds for
 * as long as it is open; a slot is free again once its tab has closed.
 */
function claimLocalDeviceId(): Promise<string> {
  claimedLocalId ??= (async () => {
    for (let n = 1; n <= 64; n++) {
      const got = await new Promise<boolean>((resolve) => {
        void navigator.locks.request(`pn-app-device-${n}`, { ifAvailable: true }, (lock) => {
          resolve(lock !== null);
          // keep the lock until the tab closes
          return lock ? new Promise<void>(() => {}) : undefined;
        });
      });
      if (got) return `tab-${n}`;
    }
    return `tab-${randomId(6)}`;
  })();
  return claimedLocalId;
}

export function deviceIdFrom(storage: Storage, prefix: string): string {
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

/**
 * The zero-setup local demo: each browser tab is a "device". The vault uses a fixed demo
 * passphrase (it protects nothing real); everything is still sealed with the real crypto.
 */
export async function startLocalSession(): Promise<AppSession> {
  const cloud = new LocalStorageCloud('pn-app-cloud');
  const passphrase = 'local demo passphrase';
  const { manifest, master } = await navigator.locks.request('pn-app-vault', async () => {
    const existing = await readManifest(cloud);
    if (existing) return { manifest: existing, master: await unlockWithPassphrase(existing, passphrase) };
    const v = await createVault(passphrase, DEFAULT_KDF);
    await cloud.write(MANIFEST_NAME, utf8.encode(JSON.stringify(v.manifest)));
    return { manifest: v.manifest, master: v.master };
  });
  const relay = new BroadcastRelay('pn-app-live');
  const session = new AppSession({
    mode: 'local',
    deviceId: await claimLocalDeviceId(),
    keyring: await Keyring.fromMaster(master, manifest.keyId),
    cloud,
    relay,
    setLiveEnabled: (on) => relay.setOnline(on),
    saveDelayMs: 3000,
    pollMs: 2000,
  });
  await session.start();
  return session;
}
