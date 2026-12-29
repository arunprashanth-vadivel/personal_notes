import type { WorkspaceSnapshot } from '../notebooks/workspace';

/** What is open on this device: a notebook, one of its sections and one of its pages. */
export interface Selection {
  notebookId?: string;
  sectionId?: string;
  pageId?: string;
}

const KEY = 'pn-selection';

export function loadSelection(): Selection {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Selection;
  } catch {
    return {};
  }
}

export function saveSelection(s: Selection): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Makes a selection valid for the current tree: anything deleted (here or on another
 * device) falls back to the first notebook, section or page that still exists.
 */
export function resolveSelection(s: Selection, snap: WorkspaceSnapshot): Selection {
  const nb = snap.notebooks.find((n) => n.id === s.notebookId) ?? snap.notebooks[0];
  if (!nb) return {};
  const sections = snap.sections[nb.id] ?? [];
  const sec = sections.find((x) => x.id === s.sectionId) ?? sections[0];
  if (!sec) return { notebookId: nb.id };
  const pages = snap.pages[sec.id] ?? [];
  const page = pages.find((p) => p.id === s.pageId) ?? pages[0];
  return { notebookId: nb.id, sectionId: sec.id, pageId: page?.id };
}
