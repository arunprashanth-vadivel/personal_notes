import { fromBase64, toBase64 } from '../../crypto/bytes';
import type { CloudFile, CloudStore } from './types';

/**
 * Stand-in for Google Drive inside one browser profile (localStorage), shared by all
 * tabs. Used only by the spike's zero-setup "local demo".
 */
export class LocalStorageCloud implements CloudStore {
  constructor(private ns = 'pn-cloud') {}

  private key(name: string) {
    return `${this.ns}:${name}`;
  }

  async list(prefix: string): Promise<CloudFile[]> {
    const out: CloudFile[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (!k.startsWith(this.key(prefix))) continue;
      const v = JSON.parse(localStorage.getItem(k)!) as { version: number };
      const name = k.slice(this.ns.length + 1);
      out.push({ id: name, name, version: String(v.version) });
    }
    return out;
  }

  async read(file: CloudFile): Promise<Uint8Array> {
    const raw = localStorage.getItem(this.key(file.name));
    if (!raw) throw new Error(`not found: ${file.name}`);
    return fromBase64((JSON.parse(raw) as { data: string }).data);
  }

  async write(name: string, data: Uint8Array): Promise<CloudFile> {
    const prev = localStorage.getItem(this.key(name));
    const version = (prev ? (JSON.parse(prev) as { version: number }).version : 0) + 1;
    localStorage.setItem(this.key(name), JSON.stringify({ version, data: toBase64(data) }));
    return { id: name, name, version: String(version) };
  }

  async remove(file: CloudFile): Promise<void> {
    localStorage.removeItem(this.key(file.name));
  }
}
