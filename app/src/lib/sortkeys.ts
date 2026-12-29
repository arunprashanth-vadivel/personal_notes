/**
 * Fractional indexing (PLAN.md §11.1 `sortKey`): string keys that sort in order, so an item
 * can be moved between two others by giving it a key between theirs, without renumbering
 * anything else. Two devices that move items at the same time never conflict; equal keys
 * (same move on both devices) are broken by id, so both devices show the same order.
 */

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

function midpoint(a: string, b: string | null): string {
  if (b !== null && a >= b) throw new Error(`sort keys out of order: ${a} >= ${b}`);
  if (b) {
    let n = 0;
    while ((a[n] ?? '0') === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = a ? DIGITS.indexOf(a[0]) : 0;
  const db = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length;
  if (db - da > 1) return DIGITS[Math.round((da + db) / 2)];
  if (b && b.length > 1) return b.slice(0, 1);
  return DIGITS[da] + midpoint(a.slice(1), null);
}

function check(key: string | null) {
  if (key === null) return;
  if (key === '' || key.endsWith('0') || [...key].some((c) => !DIGITS.includes(c))) {
    throw new Error(`invalid sort key: ${JSON.stringify(key)}`);
  }
}

/** A short key just after `a`: steps the first digit up, so appending stays short. */
function after(a: string): string {
  const d = DIGITS.indexOf(a[0]);
  if (d < DIGITS.length - 1) return DIGITS[d + 1];
  return a.length > 1 ? a[0] + after(a.slice(1)) : a + DIGITS[Math.floor(DIGITS.length / 2)];
}

/** A short key just before `b`: steps its first non-zero digit down, so prepending stays short. */
function before(b: string): string {
  let i = 0;
  while (b[i] === '0') i++;
  const d = DIGITS.indexOf(b[i]);
  return b.slice(0, i) + (d > 1 ? DIGITS[d - 1] : '0' + DIGITS[DIGITS.length - 1]);
}

/** A key that sorts after `a` and before `b` (either may be null for "start" / "end"). */
export function keyBetween(a: string | null, b: string | null): string {
  check(a);
  check(b);
  if (a !== null && b === null) return after(a);
  if (a === null && b !== null) return before(b);
  return midpoint(a ?? '', b);
}

/** Sorts items by sortKey, then by id so concurrent equal keys order the same everywhere. */
export function bySortKey<T extends { sortKey: string; id: string }>(x: T, y: T): number {
  if (x.sortKey !== y.sortKey) return x.sortKey < y.sortKey ? -1 : 1;
  return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
}
