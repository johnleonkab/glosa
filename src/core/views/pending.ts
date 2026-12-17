import type { DraftLocation } from '../drafts/drafts.ts';
import type { KeyValueStore } from '../storage/types.ts';

/**
 * What changed in a view and isn't saved yet: values edited in its table or board, and its own
 * settings (filters, order…). Kept on this device until "Save version" writes it all as one
 * version, so closing the tab never loses it.
 */
export interface PendingView {
  /** The view file's new text, or null when its settings didn't change. */
  file: string | null;
  /** New values by document path, then by property. */
  values: Record<string, Record<string, unknown>>;
  /** The view file's version these changes started from. */
  baseSha: string | null;
  updatedAt: number;
}

const PREFIX = 'pending-view:';

const keyOf = (loc: DraftLocation) => `${PREFIX}${loc.owner}/${loc.repo}@${loc.branch}:${loc.path}`;

export function createPendingViewStore(store: KeyValueStore) {
  return {
    get: (loc: DraftLocation) => store.get<PendingView>(keyOf(loc)),
    put: (loc: DraftLocation, pending: PendingView) => store.set(keyOf(loc), pending),
    discard: (loc: DraftLocation) => store.delete(keyOf(loc)),
  };
}

export type PendingViewStore = ReturnType<typeof createPendingViewStore>;

/** True when nothing is waiting to be saved. */
export function isClean(pending: PendingView | null | undefined): boolean {
  return !pending || (pending.file === null && Object.keys(pending.values).length === 0);
}

/** Records a new value; going back to the saved value forgets the change. */
export function withValue(
  pending: PendingView,
  path: string,
  property: string,
  value: unknown,
  saved: unknown,
): PendingView {
  const others = Object.entries(pending.values[path] ?? {}).filter(([k]) => k !== property);
  const doc = Object.fromEntries(sameValue(value, saved) ? others : [...others, [property, value]]);
  const rest = Object.entries(pending.values).filter(([p]) => p !== path);
  const values = Object.fromEntries(
    Object.keys(doc).length === 0 ? rest : [...rest, [path, doc]],
  ) as PendingView['values'];
  return { ...pending, values, updatedAt: Date.now() };
}

export function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) =>
    v === undefined || v === '' || (Array.isArray(v) && v.length === 0) ? null : v;
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}
