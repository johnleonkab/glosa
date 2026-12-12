import type { DraftLocation } from '../drafts/drafts.ts';
import type { RepoRef } from '../github/types.ts';
import type { KeyValueStore } from '../storage/types.ts';
import type { TextAnchor } from './anchor.ts';

/**
 * Comments on text that exists only in unsaved changes. They stay on this device and are
 * published when the version is saved; discarding the changes discards them too.
 */
export interface PendingComment {
  id: string;
  text: string;
  quote: TextAnchor | null;
  createdAt: number;
}

const PREFIX = 'pending-comment:';

const docPrefix = (loc: DraftLocation) =>
  `${PREFIX}${loc.owner}/${loc.repo}@${loc.branch}:${loc.path}#`;

export function createPendingStore(store: KeyValueStore) {
  return {
    async list(loc: DraftLocation): Promise<PendingComment[]> {
      const keys = await store.keys(docPrefix(loc));
      const items = await Promise.all(keys.map((k) => store.get<PendingComment>(k)));
      return items
        .filter((c): c is PendingComment => c !== undefined)
        .sort((a, b) => a.createdAt - b.createdAt);
    },
    add: (loc: DraftLocation, comment: PendingComment) =>
      store.set(`${docPrefix(loc)}${comment.id}`, comment),
    remove: (loc: DraftLocation, id: string) => store.delete(`${docPrefix(loc)}${id}`),
    async clear(loc: DraftLocation): Promise<void> {
      for (const key of await store.keys(docPrefix(loc))) await store.delete(key);
    },
    /** Follows a renamed document or folder. */
    async move(ref: RepoRef, branch: string, from: string, to: string): Promise<void> {
      const prefix = `${PREFIX}${ref.owner}/${ref.repo}@${branch}:`;
      for (const key of await store.keys(prefix)) {
        const rest = key.slice(prefix.length);
        const hash = rest.lastIndexOf('#');
        const path = rest.slice(0, hash);
        if (path !== from && !path.startsWith(`${from}/`)) continue;
        const value = await store.get<PendingComment>(key);
        if (value)
          await store.set(`${prefix}${to}${path.slice(from.length)}${rest.slice(hash)}`, value);
        await store.delete(key);
      }
    },
  };
}

export type PendingStore = ReturnType<typeof createPendingStore>;
