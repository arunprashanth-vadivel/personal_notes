import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { Keyring, createVault } from '../src/features/crypto';
import { DocSync } from '../src/features/sync/engine';
import { MemoryCloud } from '../src/features/sync/cloud/memoryCloud';
import { MemoryRelayHub } from '../src/features/sync/live/fakeRelay';
import { WORKSPACE_DOC_ID, Workspace } from '../src/features/notebooks/workspace';
import { firstText, initPageDoc, plainText } from '../src/features/notebooks/page';
import { bySortKey, keyBetween } from '../src/lib/sortkeys';

const FAST_KDF = { alg: 'argon2id' as const, memoryKiB: 1024, iterations: 1, parallelism: 1 };

async function waitFor(cond: () => boolean, ms = 3000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 5));
  }
}

function clock() {
  let t = 1_000;
  return () => ++t;
}

describe('sort keys', () => {
  it('always finds a key between two others, keeping order', () => {
    const keys = [keyBetween(null, null)];
    for (let i = 0; i < 300; i++) {
      const at = Math.floor(Math.random() * (keys.length + 1));
      const k = keyBetween(keys[at - 1] ?? null, keys[at] ?? null);
      keys.splice(at, 0, k);
    }
    expect([...keys].sort()).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('keeps keys short when appending or prepending many times', () => {
    let last: string | null = null;
    let first: string | null = null;
    for (let i = 0; i < 100; i++) {
      last = keyBetween(last, null);
      first = keyBetween(null, first);
    }
    expect(last!.length).toBeLessThan(8);
    expect(first!.length).toBeLessThan(8);
  });

  it('breaks ties by id so every device shows the same order', () => {
    const items = [
      { id: 'b', sortKey: 'V' },
      { id: 'a', sortKey: 'V' },
      { id: 'c', sortKey: 'U' },
    ];
    expect(items.sort(bySortKey).map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('workspace: notebooks, sections and pages', () => {
  it('a new notebook gets a first section; new pages go to the top', () => {
    const ws = new Workspace(new Y.Doc(), clock());
    const { notebookId, sectionId } = ws.createNotebook('Work');
    expect(ws.notebooks().map((n) => n.name)).toEqual(['Work']);
    expect(ws.sections(notebookId).map((s) => s.name)).toEqual(['General']);

    const p1 = ws.createPage(sectionId, 'First');
    const p2 = ws.createPage(sectionId, 'Second');
    expect(ws.pages(sectionId).map((p) => p.id)).toEqual([p2, p1]);
  });

  it('renames, reorders and moves pages between sections', () => {
    const ws = new Workspace(new Y.Doc(), clock());
    const { notebookId, sectionId } = ws.createNotebook('Work');
    const other = ws.createSection(notebookId, 'Meetings');
    const a = ws.createPage(sectionId, 'A');
    const b = ws.createPage(sectionId, 'B');
    const c = ws.createPage(sectionId, 'C'); // order: C B A

    ws.rename('page', a, 'Alpha');
    ws.rename('section', other, 'Meeting notes');
    expect(ws.get<{ title: string }>('page', a)?.title).toBe('Alpha');
    expect(ws.sections(notebookId).map((s) => s.name)).toEqual(['General', 'Meeting notes']);

    ws.moveBy('page', c, +1); // B C A
    expect(ws.pages(sectionId).map((p) => p.id)).toEqual([b, c, a]);
    ws.moveTo('page', a, 0); // A B C
    expect(ws.pages(sectionId).map((p) => p.id)).toEqual([a, b, c]);

    ws.movePage(b, other);
    expect(ws.pages(sectionId).map((p) => p.id)).toEqual([a, c]);
    expect(ws.pages(other).map((p) => p.id)).toEqual([b]);
  });

  it('deleting goes to the trash; restore brings it back; children follow their parent', () => {
    const ws = new Workspace(new Y.Doc(), clock());
    const { notebookId, sectionId } = ws.createNotebook('Personal');
    const page = ws.createPage(sectionId, 'Journal');

    ws.delete('page', page);
    expect(ws.pages(sectionId)).toEqual([]);
    expect(ws.trash().map((t) => t.kind)).toEqual(['page']);
    ws.restore('page', page);
    expect(ws.pages(sectionId).map((p) => p.title)).toEqual(['Journal']);

    ws.delete('page', page);
    ws.delete('notebook', notebookId);
    // the page is inside a deleted notebook, so only the notebook shows in the trash
    expect(ws.trash().map((t) => t.kind)).toEqual(['notebook']);
    expect(ws.notebooks()).toEqual([]);
    ws.restore('notebook', notebookId);
    expect(ws.trash().map((t) => t.kind)).toEqual(['page']);
  });

  it('purging removes an item for good and reports the page documents to delete', () => {
    const ws = new Workspace(new Y.Doc(), clock());
    const { notebookId, sectionId } = ws.createNotebook('Old');
    const p1 = ws.createPage(sectionId, 'one');
    const p2 = ws.createPage(ws.createSection(notebookId, 'More'), 'two');
    ws.delete('notebook', notebookId);
    expect(ws.purge('notebook', notebookId).sort()).toEqual([p1, p2].sort());
    expect(ws.trash()).toEqual([]);
    expect(ws.isEmpty()).toBe(true);
  });

  it('snapshot groups sections and pages for the screens', () => {
    const ws = new Workspace(new Y.Doc(), clock());
    const { notebookId, sectionId } = ws.createNotebook('Work');
    ws.createPage(sectionId, 'Weekly sync');
    const snap = ws.snapshot();
    expect(snap.notebooks).toHaveLength(1);
    expect(snap.sections[notebookId].map((s) => s.name)).toEqual(['General']);
    expect(snap.pages[sectionId].map((p) => p.title)).toEqual(['Weekly sync']);
  });
});

// ── two devices, through the real encryption and sync engine ──────────────────────────

const running: DocSync[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.stop()));
});

async function setup() {
  const { master, manifest } = await createVault('pw', FAST_KDF);
  const keyring = await Keyring.fromMaster(master, manifest.keyId);
  const cloud = new MemoryCloud();
  const hub = new MemoryRelayHub();
  async function device(name: string, opts: { live?: boolean } = {}) {
    const relay = opts.live === false ? undefined : hub.createClient();
    const open = async (kind: 'ws' | 'pg', docId: string) => {
      const doc = new Y.Doc();
      const sync = new DocSync({ doc, docId, kind, deviceId: name, keyring, cloud, relay, liveDelayMs: 5, saveDelayMs: 60_000, pollMs: 20 });
      running.push(sync);
      await sync.start();
      return { doc, sync };
    };
    const w = await open('ws', WORKSPACE_DOC_ID);
    return { name, relay, ws: new Workspace(w.doc), wsSync: w.sync, open };
  }
  return { cloud, device };
}

describe('workspace sync between laptop and phone', () => {
  it('a notebook and page made on the laptop appear on the phone instantly', async () => {
    const { device } = await setup();
    const laptop = await device('laptop');
    const phone = await device('phone');

    const { sectionId } = laptop.ws.createNotebook('Work');
    laptop.ws.createPage(sectionId, 'Weekly sync');
    await waitFor(() => phone.ws.pages(sectionId).length === 1);
    expect(phone.ws.notebooks().map((n) => n.name)).toEqual(['Work']);
    expect(phone.ws.pages(sectionId)[0].title).toBe('Weekly sync');
  });

  it('a rename on one device and a move on the other both apply', async () => {
    const { device } = await setup();
    const laptop = await device('laptop');
    const phone = await device('phone');
    const { sectionId } = laptop.ws.createNotebook('Work');
    const a = laptop.ws.createPage(sectionId, 'A');
    const b = laptop.ws.createPage(sectionId, 'B'); // B A
    await waitFor(() => phone.ws.pages(sectionId).length === 2);

    laptop.relay!.setOnline(false);
    phone.relay!.setOnline(false);
    laptop.ws.rename('page', a, 'Alpha');
    phone.ws.moveTo('page', a, 0); // A B on the phone
    laptop.relay!.setOnline(true);
    phone.relay!.setOnline(true);

    const view = (d: typeof laptop) => d.ws.pages(sectionId).map((p) => p.title).join(',');
    await waitFor(() => view(laptop) === 'Alpha,B' && view(phone) === 'Alpha,B');
    expect(b).toBeTruthy();
  });

  it('the same field changed on both devices ends up the same on both', async () => {
    const { device } = await setup();
    const laptop = await device('laptop');
    const phone = await device('phone');
    const { notebookId } = laptop.ws.createNotebook('Work');
    await waitFor(() => phone.ws.notebooks().length === 1);

    laptop.relay!.setOnline(false);
    phone.relay!.setOnline(false);
    laptop.ws.rename('notebook', notebookId, 'Work (laptop)');
    phone.ws.rename('notebook', notebookId, 'Work (phone)');
    laptop.relay!.setOnline(true);
    phone.relay!.setOnline(true);

    await waitFor(() => laptop.ws.notebooks()[0].name === phone.ws.notebooks()[0].name);
    expect(['Work (laptop)', 'Work (phone)']).toContain(laptop.ws.notebooks()[0].name);
  });

  it('with no live channel, changes still arrive through the encrypted Drive copy', async () => {
    const { device, cloud } = await setup();
    const laptop = await device('laptop', { live: false });
    const phone = await device('phone', { live: false });

    const { sectionId } = laptop.ws.createNotebook('Study');
    laptop.ws.createPage(sectionId, 'CRDTs explained');
    await laptop.wsSync.save();
    await waitFor(() => phone.ws.pages(sectionId).length === 1);

    // what is stored in the cloud is ciphertext only
    for (const [, f] of cloud.files) {
      const text = new TextDecoder().decode(f.data);
      expect(text).not.toContain('Study');
      expect(text).not.toContain('CRDTs');
    }
  });

  it('a fresh install restores the whole notebook tree from the cloud', async () => {
    const { device } = await setup();
    const laptop = await device('laptop');
    const { sectionId } = laptop.ws.createNotebook('Personal');
    laptop.ws.createPage(sectionId, 'Budget – December');
    await laptop.wsSync.save();

    const reinstalled = await device('phone-reinstalled');
    expect(reinstalled.ws.notebooks().map((n) => n.name)).toEqual(['Personal']);
    expect(reinstalled.ws.pages(sectionId).map((p) => p.title)).toEqual(['Budget – December']);
  });

  it('page text typed on the laptop appears on the phone, and the phone never re-creates the first box', async () => {
    const { device } = await setup();
    const laptop = await device('laptop');
    const phone = await device('phone');
    const { sectionId } = laptop.ws.createNotebook('Work');
    const pageId = laptop.ws.createPage(sectionId, 'Notes');

    const lp = await laptop.open('pg', pageId);
    initPageDoc(lp.doc);
    const para = new Y.XmlElement('paragraph');
    para.insert(0, [new Y.XmlText('Buy milk')]);
    firstText(lp.doc)!.insert(0, [para]);

    const pp = await phone.open('pg', pageId);
    await waitFor(() => plainText(pp.doc) === 'Buy milk');

    // the phone types too; both devices converge
    const pPara = firstText(pp.doc)!.get(0) as Y.XmlElement;
    (pPara.get(0) as Y.XmlText).insert(8, ' and bread');
    await waitFor(() => plainText(lp.doc) === 'Buy milk and bread');
  });
});
