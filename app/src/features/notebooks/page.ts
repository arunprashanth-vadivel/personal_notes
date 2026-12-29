import * as Y from 'yjs';

/**
 * The PAGE document (PLAN.md §11.1): `meta` plus `items`, one Y.Map per item on the canvas.
 * Canvas v1 is not built yet, so a page starts with a single full-width text box ("first"),
 * which is exactly what a new page looks like in the plan (§5.1). Later canvas work adds more
 * items next to it without changing this shape.
 */

export const FIRST_ITEM_ID = 'first';

export interface TextItem {
  type: 'text';
  x: number;
  y: number;
  w: number;
  z: number;
  content: Y.XmlFragment;
}

export function itemsOf(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap('items');
}

/**
 * Gives a brand-new page its first text box. Only the device that creates the page calls
 * this: if two devices both created the box, one device's typing could be lost when the
 * two `items.first` entries meet. Other devices wait for the page to arrive instead.
 */
export function initPageDoc(doc: Y.Doc): void {
  doc.transact(() => {
    const items = itemsOf(doc);
    if (items.has(FIRST_ITEM_ID)) return;
    doc.getMap('meta').set('background', 'plain');
    const item = new Y.Map<unknown>();
    item.set('type', 'text');
    item.set('x', 0);
    item.set('y', 0);
    item.set('w', 720);
    item.set('z', 0);
    item.set('locked', false);
    item.set('content', new Y.XmlFragment());
    items.set(FIRST_ITEM_ID, item);
  });
}

/** The rich-text content of the page's first text box, once the page has arrived. */
export function firstText(doc: Y.Doc): Y.XmlFragment | undefined {
  const item = itemsOf(doc).get(FIRST_ITEM_ID);
  const content = item instanceof Y.Map ? item.get('content') : undefined;
  return content instanceof Y.XmlFragment ? content : undefined;
}

/** Plain text of a page's first text box (for tests and, later, snippets in the page list). */
export function plainText(doc: Y.Doc): string {
  const frag = firstText(doc);
  if (!frag) return '';
  const BLOCKS = new Set(['paragraph', 'heading', 'codeBlock']);
  const walk = (n: Y.XmlElement | Y.XmlText | Y.XmlFragment): string => {
    if (n instanceof Y.XmlText) return n.toString().replace(/<[^>]+>/g, '');
    const inner = n.toArray().map((c) => walk(c as Y.XmlElement | Y.XmlText)).join('');
    return n instanceof Y.XmlElement && BLOCKS.has(n.nodeName) ? inner + '\n' : inner;
  };
  return walk(frag).trim();
}
