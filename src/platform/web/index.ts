import { createPendingStore } from '../../core/comments/pending.ts';
import { createDraftStore } from '../../core/drafts/drafts.ts';
import { createGitHubClient } from '../../core/github/client.ts';
import { createWebAuthProvider } from './auth.ts';
import { createIdbStore } from './idb-store.ts';

/** Everything platform-specific, wired once. Electron will provide its own version of this. */
export function createWebPlatform() {
  const auth = createWebAuthProvider();
  const storage = createIdbStore();
  return {
    auth,
    github: createGitHubClient(() => auth.getGitHubToken()),
    drafts: createDraftStore(storage),
    pendingComments: createPendingStore(storage),
  };
}

export type Platform = ReturnType<typeof createWebPlatform>;
