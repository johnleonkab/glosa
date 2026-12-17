/** Small helpers for lists people put in their own order (tabs, a board's columns…). */

/** Moves `item` to just before `before` (or to the end when null), returning the new list. */
export function moveKey<T>(items: readonly T[], item: T, before: T | null): T[] {
  const rest = items.filter((k) => k !== item);
  const at = before === null ? -1 : rest.indexOf(before);
  return at === -1 ? [...rest, item] : [...rest.slice(0, at), item, ...rest.slice(at)];
}

/**
 * Where to drop `item` so it lands on `target`'s place: after it when moving forward, before it
 * when moving back. Returns the `before` for moveKey (null: the end).
 */
export function dropBefore<T>(items: readonly T[], item: T, target: T): T | null | undefined {
  const from = items.indexOf(item);
  const to = items.indexOf(target);
  if (from === -1 || to === -1 || from === to) return undefined;
  return from < to ? (items[to + 1] ?? null) : target;
}
