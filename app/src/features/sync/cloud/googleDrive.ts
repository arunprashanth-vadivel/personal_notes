import type { CloudFile, CloudStore } from './types';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export class DriveError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DriveError';
  }
}

/**
 * Google Drive `appDataFolder` (scope `drive.appdata`): a hidden folder only this app can
 * see. File names hold only random ids; contents are sealed envelopes (PLAN.md §11.2).
 */
export class GoogleDriveStore implements CloudStore {
  private idsByName = new Map<string, string>();

  /** `getToken` returns a current OAuth access token with the drive.appdata scope. */
  constructor(private getToken: () => Promise<string>) {}

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(url, {
        ...init,
        headers: { ...(init.headers ?? {}), Authorization: `Bearer ${await this.getToken()}` },
      });
      if (res.ok) return res;
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= 4) throw new DriveError(res.status, `Drive ${res.status}: ${await res.text()}`);
      await new Promise((r) => setTimeout(r, 2 ** attempt * 500 + Math.random() * 250));
    }
  }

  async list(prefix: string): Promise<CloudFile[]> {
    const out: CloudFile[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        // `contains` does prefix matching on names; filtered exactly below.
        q: `name contains '${prefix.replace(/'/g, "\\'")}' and trashed = false`,
        fields: 'nextPageToken, files(id, name, version)',
        pageSize: '1000',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const body = (await (await this.request(`${API}/files?${params}`)).json()) as {
        nextPageToken?: string;
        files: CloudFile[];
      };
      for (const f of body.files) {
        if (!f.name.startsWith(prefix)) continue;
        this.idsByName.set(f.name, f.id);
        out.push({ id: f.id, name: f.name, version: String(f.version) });
      }
      pageToken = body.nextPageToken;
    } while (pageToken);
    return out;
  }

  async read(file: CloudFile): Promise<Uint8Array> {
    const res = await this.request(`${API}/files/${encodeURIComponent(file.id)}?alt=media`);
    return new Uint8Array(await res.arrayBuffer());
  }

  async write(name: string, data: Uint8Array): Promise<CloudFile> {
    let id = this.idsByName.get(name);
    if (!id) id = (await this.list(name)).find((f) => f.name === name)?.id;
    const blob = new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
    let res: Response;
    if (id) {
      res = await this.request(`${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=id,name,version`, {
        method: 'PATCH',
        body: blob,
      });
    } else {
      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify({ name, parents: ['appDataFolder'] })], { type: 'application/json' }));
      form.append('file', blob);
      res = await this.request(`${UPLOAD}/files?uploadType=multipart&fields=id,name,version`, { method: 'POST', body: form });
    }
    const f = (await res.json()) as CloudFile;
    this.idsByName.set(name, f.id);
    return { id: f.id, name: f.name, version: String(f.version) };
  }

  async remove(file: CloudFile): Promise<void> {
    await this.request(`${API}/files/${encodeURIComponent(file.id)}`, { method: 'DELETE' });
    this.idsByName.delete(file.name);
  }
}
