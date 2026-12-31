import type { CloudFile, CloudStore } from './types';

/** In-memory cloud for tests. `failing = true` simulates Drive being unreachable. */
export class MemoryCloud implements CloudStore {
  readonly files = new Map<string, { id: string; data: Uint8Array; version: number }>();
  failing = false;
  writes = 0;
  private nextId = 1;

  private check() {
    if (this.failing) throw new Error('cloud unavailable');
  }

  async list(prefix: string): Promise<CloudFile[]> {
    this.check();
    return [...this.files.entries()]
      .filter(([name]) => name.startsWith(prefix))
      .map(([name, f]) => ({ id: f.id, name, version: String(f.version) }));
  }

  async read(file: CloudFile): Promise<Uint8Array> {
    this.check();
    const f = this.files.get(file.name);
    if (!f) throw new Error(`not found: ${file.name}`);
    return f.data.slice();
  }

  async write(name: string, data: Uint8Array): Promise<CloudFile> {
    this.check();
    this.writes++;
    const prev = this.files.get(name);
    const f = { id: prev?.id ?? String(this.nextId++), data: data.slice(), version: (prev?.version ?? 0) + 1 };
    this.files.set(name, f);
    return { id: f.id, name, version: String(f.version) };
  }

  async remove(file: CloudFile): Promise<void> {
    this.check();
    this.files.delete(file.name);
  }
}
