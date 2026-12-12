import posthog from 'posthog-js';
import {
  GitHubAuthError,
  type AuthProvider,
  type SessionInfo,
  type SignInProvider,
} from '../../core/auth/types.ts';

const CSRF_HEADER = { 'X-Glosa-Request': '1' };

/** Auth for the web build: talks to the Glosa server, which keeps tokens in an encrypted cookie. */
export function createWebAuthProvider(): AuthProvider {
  // The access token lives only in memory; reloading the page fetches it again.
  let cached: { token: string; expiresAt: number | null } | null = null;
  let inflight: Promise<string> | null = null;

  const fresh = () =>
    cached !== null && (cached.expiresAt === null || cached.expiresAt - 60_000 > Date.now());

  async function requestToken(): Promise<string> {
    const res = await fetch('/api/github/token', {
      method: 'POST',
      headers: CSRF_HEADER,
      credentials: 'same-origin',
    });
    if (res.status === 401) {
      cached = null;
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new GitHubAuthError(
        body.error === 'github_reauth_required' ? 'reauth_required' : 'not_connected',
      );
    }
    if (!res.ok) throw new Error(`Token request failed (${res.status})`);
    const data = (await res.json()) as { token: string; expiresAt: number | null };
    cached = data;
    return data.token;
  }

  return {
    async getSession(): Promise<SessionInfo> {
      const res = await fetch('/api/session', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`Session request failed (${res.status})`);
      return (await res.json()) as SessionInfo;
    },

    getGitHubToken() {
      if (cached && fresh()) return Promise.resolve(cached.token);
      inflight ??= requestToken().finally(() => {
        inflight = null;
      });
      return inflight;
    },

    signIn(provider: SignInProvider, returnTo = window.location.pathname + window.location.search) {
      if (posthog.__loaded) posthog.capture('sign_in_started', { provider });
      window.location.assign(`/auth/${provider}/start?returnTo=${encodeURIComponent(returnTo)}`);
    },

    async disconnect(provider: SignInProvider) {
      if (provider === 'github') cached = null;
      const res = await fetch(`/auth/${provider}/disconnect`, {
        method: 'POST',
        headers: CSRF_HEADER,
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error(`Disconnect failed (${res.status})`);
      if (posthog.__loaded) posthog.capture('account_disconnected', { provider });
    },

    async signOut() {
      cached = null;
      // Start the next person on a fresh anonymous id (no-op when PostHog is not initialised).
      if (posthog.__loaded) {
        posthog.capture('user_signed_out');
        posthog.reset();
      }
      await fetch('/auth/logout', {
        method: 'POST',
        headers: CSRF_HEADER,
        credentials: 'same-origin',
      });
    },
  };
}

export interface PublicConfig {
  googleEnabled: boolean;
  /** This instance's source code (AGPL-3.0 requires offering it to its users). */
  sourceUrl: string;
  githubAppInstallUrl: string;
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  const res = await fetch('/api/config');
  if (!res.ok) throw new Error(`Config request failed (${res.status})`);
  return (await res.json()) as PublicConfig;
}
