import type { AuthProvider } from '../core/auth/types.ts';
import type { createPendingStore } from '../core/comments/pending.ts';
import type { createDraftStore } from '../core/drafts/drafts.ts';
import type { GitHubClient } from '../core/github/client.ts';
import type { RecapWriter } from '../core/recap/types.ts';
import type { PendingViewStore } from '../core/views/pending.ts';

/** What this instance offers, as the sign-in screens and settings need it. */
export interface PublicConfig {
  googleEnabled: boolean;
  /** It can write "What changed" recaps (it has a Gemini key). */
  recapEnabled: boolean;
  /** This instance's source code (AGPL-3.0 requires offering it to its users). */
  sourceUrl: string;
  githubAppInstallUrl: string;
}

/** Everything platform-specific, wired once: the web build and the desktop app each make one. */
export interface Platform {
  kind: 'web' | 'desktop';
  auth: AuthProvider;
  github: GitHubClient;
  drafts: ReturnType<typeof createDraftStore>;
  pendingComments: ReturnType<typeof createPendingStore>;
  /** Unsaved changes made in views (values and settings), on this device. */
  pendingViews: PendingViewStore;
  /** Writes recaps through the Glosa server. Null where there is none (the desktop app). */
  writeRecap: RecapWriter | null;
  config: () => Promise<PublicConfig>;
}
