export interface GoogleIdentity {
  sub: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

export interface GitHubProfile {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
}

export interface SessionInfo {
  google: GoogleIdentity | null;
  github: GitHubProfile | null;
}

export type SignInProvider = 'google' | 'github';

export class GitHubAuthError extends Error {
  readonly reason: 'not_connected' | 'reauth_required';
  constructor(reason: GitHubAuthError['reason']) {
    super(`GitHub authentication failed: ${reason}`);
    this.name = 'GitHubAuthError';
    this.reason = reason;
  }
}

/**
 * How the app signs people in and gets GitHub tokens.
 * Web: a small stateless server with encrypted cookies.
 * Electron (later): GitHub device flow and loopback OAuth, tokens kept in the OS keychain.
 */
export interface AuthProvider {
  getSession(): Promise<SessionInfo>;
  /** Returns a valid GitHub access token, refreshing it when needed. */
  getGitHubToken(): Promise<string>;
  signIn(provider: SignInProvider, returnTo?: string): void;
  /** Disconnects one account; disconnecting the last one signs out. */
  disconnect(provider: SignInProvider): Promise<void>;
  signOut(): Promise<void>;
}
