import {
  GitHubAuthError,
  type AuthProvider,
  type SessionInfo,
  type SignInProvider,
} from '../../core/auth/types.ts';
import i18n from '../../i18n';
import type { DesktopBridge } from './bridge.ts';

/**
 * Auth for the desktop app: GitHub only, through the device flow run by the main process
 * (no client secret in the app). Google sign-in is a web-only convenience.
 */
export function createDesktopAuthProvider(bridge: DesktopBridge): AuthProvider {
  let cached: { token: string; expiresAt: number | null } | null = null;
  let inflight: Promise<string> | null = null;

  const fresh = () =>
    cached !== null && (cached.expiresAt === null || cached.expiresAt - 60_000 > Date.now());

  async function requestToken(): Promise<string> {
    const result = await bridge.token();
    if ('error' in result) {
      cached = null;
      throw new GitHubAuthError(result.error);
    }
    cached = result;
    return result.token;
  }

  return {
    getSession(): Promise<SessionInfo> {
      return bridge.session();
    },

    getGitHubToken() {
      if (cached && fresh()) return Promise.resolve(cached.token);
      inflight ??= requestToken().finally(() => {
        inflight = null;
      });
      return inflight;
    },

    signIn(provider: SignInProvider) {
      if (provider !== 'github') return;
      void bridge.signIn({
        title: i18n.t('desktop.signIn.title'),
        detail: i18n.t('desktop.signIn.detail', { code: '{{code}}' }),
        cancel: i18n.t('desktop.signIn.cancel'),
        webTitle: i18n.t('desktop.signIn.webTitle'),
        webDetail: i18n.t('desktop.signIn.webDetail'),
        useCode: i18n.t('desktop.signIn.useCode'),
      });
    },

    async disconnect() {
      cached = null;
      await bridge.signOut();
    },

    async signOut() {
      cached = null;
      await bridge.signOut();
    },
  };
}
