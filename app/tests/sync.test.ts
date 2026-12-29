import { afterEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { Keyring, createVault } from '../src/features/crypto';
import { DocSync } from '../src/features/sync/engine';
import { MemoryCloud } from '../src/features/sync/cloud/memoryCloud';
import { MemoryRelayHub, type MemoryRelay } from '../src/features/sync/live/fakeRelay';

const FAST_KDF = { alg: 'argon2id' as const, memoryKiB: 1024, iterations: 1, parallelism: 1 };

async function waitFor(cond: () => boolean, ms = 3000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error('timed out waiting for condition');
    await new Promise((r) => setTimeout(r, 5));
  }
}

interface Device {
  name: string;
  doc: Y.Doc;
  sync: DocSync;
  relay?: MemoryRelay;
  text: () => string;
}

const running: DocSync[] = [];
afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.stop()));
});

async function setup(opts: { live: boolean }) {
  const { master, manifest } = await createVault('pw', FAST_KDF);
  const keyring = await Keyring.fromMaster(master, manifest.keyId);
  const cloud = new MemoryCloud();
  const hub = new MemoryRelayHub();

  async function device(name: string, docId = 'page-1'): Promise<Device> {
    const doc = new Y.Doc();
    const relay = opts.live ? hub.createClient() : undefined;
    const sync = new DocSync({
      doc, docId, kind: 'pg', deviceId: name, keyring, cloud, relay,
      liveDelayMs: 5, saveDelayMs: 60_000, pollMs: 20,
    });
    running.push(sync);
    await sync.start();
    return { name, doc, sync, relay, text: () => doc.getText('body').toString() };
  }
  return { cloud, hub, keyring, device };
}

describe('instant sync over the live channel', () => {
  it('a note typed on the laptop appears on the phone', async () => {
    const { device } = await setup({ live: true });
    const laptop = await device('laptop');
    const phone = await device('phone');

    laptop.doc.getText('body').insert(0, 'Buy milk');
    await waitFor(() => phone.text() === 'Buy milk');
    expect(phone.sync.status.lastLatencyMs).toBeGreaterThanOrEqual(0);
    expect(phone.sync.status.lastLatencyMs).toBeLessThan(1000);
  });

  it('receiving changes never triggers an upload (no ping-pong)', async () => {
    const { device, cloud } = await setup({ live: true });
    const laptop = await device('laptop');
    const phone = await device('phone');

    laptop.doc.getText('body').insert(0, 'Hello');
    await waitFor(() => phone.text() === 'Hello');
    expect(phone.sync.status.dirty).toBe(false);
    await phone.sync.save();
    expect([...cloud.files.keys()].some((n) => n.endsWith('.phone'))).toBe(false);
  });

  it('edits made offline on both devices merge with zero lost text', async () => {
    const { device } = await setup({ live: true });
    const laptop = await device('laptop');
    const phone = await device('phone');
    laptop.doc.getText('body').insert(0, 'Shopping: bread');
    await waitFor(() => phone.text() === 'Shopping: bread');

    laptop.relay!.setOnline(false);
    phone.relay!.setOnline(false);
    laptop.doc.getText('body').insert(0, '[top] ');
    phone.doc.getText('body').insert(phone.text().length, ' ✓');
    await laptop.sync.flushLive();
    await phone.sync.flushLive();
    expect(laptop.text()).not.toBe(phone.text());

    laptop.relay!.setOnline(true);
    phone.relay!.setOnline(true);
    await waitFor(() => laptop.text() === phone.text());
    expect(laptop.text()).toBe('[top] Shopping: bread ✓');
  });

  it('concurrent moves and text edits on the same canvas item both apply', async () => {
    const { device } = await setup({ live: true });
    const laptop = await device('laptop');
    const phone = await device('phone');
    const items = laptop.doc.getMap<Y.Map<unknown>>('items');
    const box = new Y.Map<unknown>();
    box.set('x', 10);
    box.set('content', new Y.Text('Agenda'));
    items.set('box-1', box);
    await waitFor(() => phone.doc.getMap('items').has('box-1'));

    laptop.relay!.setOnline(false);
    phone.relay!.setOnline(false);
    (laptop.doc.getMap<Y.Map<unknown>>('items').get('box-1')!).set('x', 300);
    (phone.doc.getMap<Y.Map<unknown>>('items').get('box-1')!.get('content') as Y.Text).insert(6, ' items');
    await laptop.sync.flushLive();
    await phone.sync.flushLive();
    laptop.relay!.setOnline(true);
    phone.relay!.setOnline(true);

    for (const d of [laptop, phone]) {
      const b = d.doc.getMap<Y.Map<unknown>>('items').get('box-1')!;
      await waitFor(() => b.get('x') === 300 && (b.get('content') as Y.Text).toString() === 'Agenda items');
    }
  });
});

describe('permanent copies in Drive', () => {
  it('sync still works through Drive when the live channel is unavailable', async () => {
    const { device } = await setup({ live: false });
    const laptop = await device('laptop');
    const phone = await device('phone');
    expect(laptop.sync.status.live).toBe('none');

    laptop.doc.getText('body').insert(0, 'Written without the live channel');
    await laptop.sync.save();
    await waitFor(() => phone.text() === 'Written without the live channel'); // phone polls Drive
  });

  it('each device writes only its own file, and files in the cloud are unreadable', async () => {
    const { device, cloud } = await setup({ live: true });
    const laptop = await device('laptop');
    const phone = await device('phone');
    laptop.doc.getText('body').insert(0, 'Private diary entry');
    phone.doc.getText('body').insert(0, 'Phone note. ');
    await laptop.sync.save();
    await phone.sync.save();

    expect([...cloud.files.keys()].sort()).toEqual(['pg.page-1.laptop', 'pg.page-1.phone']);
    for (const f of cloud.files.values()) {
      expect(Buffer.from(f.data).toString('latin1')).not.toContain('diary');
    }
  });

  it('a fresh install restores everything from Drive', async () => {
    const { device, cloud } = await setup({ live: true });
    const laptop = await device('laptop');
    laptop.doc.getText('body').insert(0, 'Everything comes back');
    await laptop.sync.save();
    expect(cloud.files.size).toBe(1);

    const newPhone = await device('phone-reinstalled');
    expect(newPhone.text()).toBe('Everything comes back');
  });

  it('a failed upload keeps the edits marked unsaved and succeeds on retry', async () => {
    const { device, cloud } = await setup({ live: false });
    const laptop = await device('laptop');
    laptop.doc.getText('body').insert(0, 'Draft');
    cloud.failing = true;
    await expect(laptop.sync.save()).rejects.toThrow('cloud unavailable');
    expect(laptop.sync.status.dirty).toBe(true);
    cloud.failing = false;
    await laptop.sync.save();
    expect(laptop.sync.status.dirty).toBe(false);
    expect(cloud.files.has('pg.page-1.laptop')).toBe(true);
  });
});
