import { createPendingStore } from '../../core/comments/pending.ts';
import { createDraftStore } from '../../core/drafts/drafts.ts';
import { createGitHubClient } from '../../core/github/client.ts';
import { createPendingViewStore } from '../../core/views/pending.ts';
import type { Platform } from '../types.ts';
import { createWebAuthProvider, fetchPublicConfig } from './auth.ts';
import { createIdbStore } from './idb-store.ts';
import { writeRecap } from './recap.ts';

/** The web build: a small stateless server signs people in; drafts live in IndexedDB. */
export function createWebPlatform(): Platform {
  const auth = createWebAuthProvider();
  const storage = createIdbStore();
  return {
    kind: 'web',
    auth,
    github: createGitHubClient(() => auth.getGitHubToken()),
    drafts: createDraftStore(storage),
    pendingComments: createPendingStore(storage),
    pendingViews: createPendingViewStore(storage),
    writeRecap,
    config: fetchPublicConfig,
  };
}
