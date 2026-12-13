import type { SessionInfo } from '../../core/auth/types.ts';
import type { PublicConfig } from '../types.ts';

/** Texts for the native sign-in dialog, in the interface language. `{{code}}` is replaced. */
export interface SignInTexts {
  title: string;
  detail: string;
  cancel: string;
  /** Signing in through the Glosa website, with "use a code" as the way out. */
  webTitle: string;
  webDetail: string;
  useCode: string;
}

export type TokenResult =
  { token: string; expiresAt: number | null } | { error: 'not_connected' | 'reauth_required' };

/**
 * What the desktop app's main process offers the page (desktop/preload.ts). Tokens never reach
 * the page's storage: the main process keeps them in the macOS keychain-backed safeStorage.
 */
export interface DesktopBridge {
  session: () => Promise<SessionInfo>;
  token: () => Promise<TokenResult>;
  /** GitHub device flow; resolves true once signed in (the window then reloads). */
  signIn: (texts: SignInTexts) => Promise<boolean>;
  signOut: () => Promise<void>;
  config: () => Promise<PublicConfig>;
}

/** The bridge when running inside the desktop app, undefined in a browser. */
export function desktopBridge(): DesktopBridge | undefined {
  return (window as Window & { glosaDesktop?: DesktopBridge }).glosaDesktop;
}
