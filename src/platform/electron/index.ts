import { createPendingStore } from '../../core/comments/pending.ts';
import { createDraftStore } from '../../core/drafts/drafts.ts';
import { createGitHubClient } from '../../core/github/client.ts';
import { createPendingViewStore } from '../../core/views/pending.ts';
import type { Platform } from '../types.ts';
import { createIdbStore } from '../web/idb-store.ts';
import { createDesktopAuthProvider } from './auth.ts';
import type { DesktopBridge } from './bridge.ts';

/**
 * The desktop app (desktop/): the same interface, signed in through the main process.
 * Unsaved changes stay in the app's own IndexedDB, which Electron keeps on disk.
 */
export function createDesktopPlatform(bridge: DesktopBridge): Platform {
  const auth = createDesktopAuthProvider(bridge);
  const storage = createIdbStore();
  return {
    kind: 'desktop',
    auth,
    github: createGitHubClient(() => auth.getGitHubToken()),
    drafts: createDraftStore(storage),
    pendingComments: createPendingStore(storage),
    pendingViews: createPendingViewStore(storage),
    writeRecap: null,
    config: () => bridge.config(),
  };
}
