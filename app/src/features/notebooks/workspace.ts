import * as Y from 'yjs';
import { randomId } from '../crypto';
import { bySortKey, keyBetween } from '../../lib/sortkeys';
import { notebookPalette } from '../../theme/tokens';

/**
 * The WORKSPACE document (PLAN.md §11.1): the whole notebook tree, one per account.
 * notebooks / sections / pages are Y.Maps of Y.Maps, so concurrent edits to different
 * fields (a rename on the phone, a move on the laptop) both apply, and edits to the same
 * field resolve the same way on every device. Deletes are soft (`deletedAt`) for the Trash.
 */

export const WORKSPACE_DOC_ID = 'workspace';

export type Kind = 'notebook' | 'section' | 'page';

export interface Notebook {
  id: string;
  name: string;
  color: string;
  sortKey: string;
  createdAt: number;
  deletedAt?: number;
}

export interface Section {
  id: string;
  notebookId: string;
  name: string;
  color: string;
  sortKey: string;
  deletedAt?: number;
}

export interface Page {
  id: string;
  sectionId: string;
  title: string;
  sortKey: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type TrashItem =
  | { kind: 'notebook'; item: Notebook }
  | { kind: 'section'; item: Section; notebook: Notebook }
  | { kind: 'page'; item: Page; section: Section; notebook: Notebook };

export interface WorkspaceSnapshot {
  notebooks: Notebook[];
  /** live sections of live notebooks, by notebook id, in order */
  sections: Record<string, Section[]>;
  /** live pages of live sections, by section id, in order */
  pages: Record<string, Page[]>;
  trash: TrashItem[];
}

const MAP_NAME: Record<Kind, string> = { notebook: 'notebooks', section: 'sections', page: 'pages' };

type Fields = Record<string, unknown>;

function readMap<T>(id: string, m: Y.Map<unknown>): T {
  return { id, ...(m.toJSON() as Fields) } as T;
}

export class Workspace {
  constructor(
    readonly doc: Y.Doc,
    private readonly now: () => number = () => Date.now(),
    private readonly newId: () => string = () => randomId(9),
  ) {}

  private map(kind: Kind): Y.Map<Y.Map<unknown>> {
    return this.doc.getMap(MAP_NAME[kind]);
  }

  private all<T extends { id: string }>(kind: Kind): T[] {
    const out: T[] = [];
    this.map(kind).forEach((m, id) => {
      if (m instanceof Y.Map) out.push(readMap<T>(id, m));
    });
    return out;
  }

  get<T>(kind: Kind, id: string): T | undefined {
    const m = this.map(kind).get(id);
    return m instanceof Y.Map ? readMap<T>(id, m) : undefined;
  }

  private insert(kind: Kind, fields: Fields): string {
    const id = this.newId();
    const m = new Y.Map<unknown>();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) m.set(k, v);
    this.map(kind).set(id, m);
    return id;
  }

  private set(kind: Kind, id: string, fields: Fields) {
    const m = this.map(kind).get(id);
    if (!(m instanceof Y.Map)) throw new Error(`no ${kind} with id ${id}`);
    this.doc.transact(() => {
      for (const [k, v] of Object.entries(fields)) {
        if (v === undefined) m.delete(k);
        else if (m.get(k) !== v) m.set(k, v);
      }
    });
  }

  // ── reading ──────────────────────────────────────────────────────────────────────

  notebooks(): Notebook[] {
    return this.all<Notebook>('notebook').filter((n) => !n.deletedAt).sort(bySortKey);
  }

  sections(notebookId: string): Section[] {
    return this.all<Section>('section').filter((s) => s.notebookId === notebookId && !s.deletedAt).sort(bySortKey);
  }

  pages(sectionId: string): Page[] {
    return this.all<Page>('page').filter((p) => p.sectionId === sectionId && !p.deletedAt).sort(bySortKey);
  }

  /** Siblings used for ordering: notebooks, the sections of one notebook, or the pages of one section. */
  private siblings(kind: Kind, id: string): Array<{ id: string; sortKey: string }> {
    if (kind === 'notebook') return this.notebooks();
    if (kind === 'section') return this.sections(this.get<Section>('section', id)!.notebookId);
    return this.pages(this.get<Page>('page', id)!.sectionId);
  }

  /** Deleted things whose parents still exist, newest first. Children of a deleted parent go with it. */
  trash(): TrashItem[] {
    const notebooks = new Map(this.all<Notebook>('notebook').map((n) => [n.id, n]));
    const sections = new Map(this.all<Section>('section').map((s) => [s.id, s]));
    const out: TrashItem[] = [];
    for (const n of notebooks.values()) if (n.deletedAt) out.push({ kind: 'notebook', item: n });
    for (const s of sections.values()) {
      const nb = notebooks.get(s.notebookId);
      if (s.deletedAt && nb && !nb.deletedAt) out.push({ kind: 'section', item: s, notebook: nb });
    }
    for (const p of this.all<Page>('page')) {
      const sec = sections.get(p.sectionId);
      const nb = sec && notebooks.get(sec.notebookId);
      if (p.deletedAt && sec && nb && !sec.deletedAt && !nb.deletedAt) out.push({ kind: 'page', item: p, section: sec, notebook: nb });
    }
    return out.sort((a, b) => (b.item.deletedAt ?? 0) - (a.item.deletedAt ?? 0));
  }

  snapshot(): WorkspaceSnapshot {
    const notebooks = this.notebooks();
    const sections: Record<string, Section[]> = {};
    const pages: Record<string, Page[]> = {};
    for (const n of notebooks) {
      sections[n.id] = this.sections(n.id);
      for (const s of sections[n.id]) pages[s.id] = this.pages(s.id);
    }
    return { notebooks, sections, pages, trash: this.trash() };
  }

  isEmpty(): boolean {
    return this.map('notebook').size === 0;
  }

  // ── changing ─────────────────────────────────────────────────────────────────────

  /** Creates a notebook with one empty section, at the end. */
  createNotebook(name: string, color?: string): { notebookId: string; sectionId: string } {
    let ids!: { notebookId: string; sectionId: string };
    this.doc.transact(() => {
      const list = this.notebooks();
      const notebookId = this.insert('notebook', {
        name,
        color: color ?? notebookPalette[this.map('notebook').size % notebookPalette.length],
        sortKey: keyBetween(list.at(-1)?.sortKey ?? null, null),
        createdAt: this.now(),
      });
      const sectionId = this.createSection(notebookId, 'General');
      ids = { notebookId, sectionId };
    });
    return ids;
  }

  createSection(notebookId: string, name: string, color?: string): string {
    const nb = this.get<Notebook>('notebook', notebookId);
    if (!nb) throw new Error(`no notebook with id ${notebookId}`);
    const list = this.sections(notebookId);
    return this.insert('section', {
      notebookId,
      name,
      color: color ?? nb.color,
      sortKey: keyBetween(list.at(-1)?.sortKey ?? null, null),
    });
  }

  /** Creates a page at the top of its section (newest first, like OneNote's "New page"). */
  createPage(sectionId: string, title = ''): string {
    if (!this.get<Section>('section', sectionId)) throw new Error(`no section with id ${sectionId}`);
    const list = this.pages(sectionId);
    const t = this.now();
    return this.insert('page', {
      sectionId,
      title,
      sortKey: keyBetween(null, list[0]?.sortKey ?? null),
      createdAt: t,
      updatedAt: t,
    });
  }

  rename(kind: Kind, id: string, name: string): void {
    this.set(kind, id, kind === 'page' ? { title: name, updatedAt: this.now() } : { name });
  }

  setColor(kind: 'notebook' | 'section', id: string, color: string): void {
    this.set(kind, id, { color });
  }

  /** Marks a page as just edited (its list shows "edited 2 min ago"). */
  touchPage(id: string): void {
    this.set('page', id, { updatedAt: this.now() });
  }

  /** Moves an item to position `index` among its siblings (0 = first). */
  moveTo(kind: Kind, id: string, index: number): void {
    const others = this.siblings(kind, id).filter((s) => s.id !== id);
    const i = Math.max(0, Math.min(index, others.length));
    const before = others[i - 1]?.sortKey ?? null;
    const after = others[i]?.sortKey ?? null;
    // Equal neighbouring keys (from a concurrent move elsewhere) leave no gap: go just after `before`.
    const sortKey = before !== null && after !== null && before >= after ? keyBetween(before, null) : keyBetween(before, after);
    this.set(kind, id, { sortKey });
  }

  /** Moves an item up (-1) or down (+1) among its siblings. */
  moveBy(kind: Kind, id: string, delta: number): void {
    const list = this.siblings(kind, id);
    const i = list.findIndex((s) => s.id === id);
    if (i < 0) return;
    this.moveTo(kind, id, i + delta);
  }

  /** Moves a page into another section, at the top. */
  movePage(pageId: string, sectionId: string): void {
    if (!this.get<Section>('section', sectionId)) throw new Error(`no section with id ${sectionId}`);
    const first = this.pages(sectionId)[0];
    this.set('page', pageId, { sectionId, sortKey: keyBetween(null, first?.sortKey ?? null) });
  }

  delete(kind: Kind, id: string): void {
    this.set(kind, id, { deletedAt: this.now() });
  }

  restore(kind: Kind, id: string): void {
    this.set(kind, id, { deletedAt: undefined });
  }

  /**
   * Removes a trashed item for good, with everything inside it. Returns the ids of the
   * pages removed, so their page documents can be deleted too.
   */
  purge(kind: Kind, id: string): string[] {
    const pageIds: string[] = [];
    this.doc.transact(() => {
      const sectionIds =
        kind === 'notebook'
          ? this.all<Section>('section').filter((s) => s.notebookId === id).map((s) => s.id)
          : kind === 'section'
            ? [id]
            : [];
      for (const p of this.all<Page>('page')) {
        if (kind === 'page' ? p.id === id : sectionIds.includes(p.sectionId)) pageIds.push(p.id);
      }
      for (const p of pageIds) this.map('page').delete(p);
      for (const s of sectionIds) this.map('section').delete(s);
      if (kind === 'notebook') this.map('notebook').delete(id);
    });
    return pageIds;
  }

  /** Calls `cb` after every change, local or remote. */
  observe(cb: () => void): () => void {
    const maps = (['notebook', 'section', 'page'] as Kind[]).map((k) => this.map(k));
    for (const m of maps) m.observeDeep(cb);
    return () => {
      for (const m of maps) m.unobserveDeep(cb);
    };
  }
}
