import type { RepoRef } from '../github/types.ts';
import type { KeyValueStore } from '../storage/types.ts';

/**
 * Unsaved changes, kept on this device until the person saves a version.
 * baseSha is the file version the draft started from; it detects conflicting edits.
 */
export interface LocalDraft {
  text: string;
  baseSha: string | null;
  updatedAt: number;
}

export interface DraftLocation extends RepoRef {
  branch: string;
  path: string;
}

const PREFIX = 'draft:';

export function draftKey(loc: DraftLocation): string {
  return `${PREFIX}${loc.owner}/${loc.repo}@${loc.branch}:${loc.path}`;
}

export function createDraftStore(store: KeyValueStore) {
  return {
    get: (loc: DraftLocation) => store.get<LocalDraft>(draftKey(loc)),
    put: (loc: DraftLocation, draft: LocalDraft) => store.set(draftKey(loc), draft),
    discard: (loc: DraftLocation) => store.delete(draftKey(loc)),
    async listForBranch(ref: RepoRef, branch: string): Promise<string[]> {
      const prefix = `${PREFIX}${ref.owner}/${ref.repo}@${branch}:`;
      const keys = await store.keys(prefix);
      return keys.map((k) => k.slice(prefix.length));
    },
  };
}

export type DraftStore = ReturnType<typeof createDraftStore>;
