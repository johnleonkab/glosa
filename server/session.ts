import { EncryptJWT, jwtDecrypt } from 'jose';

/**
 * The whole session lives in an encrypted, httpOnly cookie. The server keeps no state,
 * so it can be restarted or run as several copies without a database.
 */

export interface GoogleIdentity {
  sub: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}

export interface GitHubAccount {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
  accessToken: string;
  /** Epoch ms. Null when the GitHub App has token expiration turned off. */
  accessTokenExpiresAt: number | null;
  refreshToken: string | null;
  refreshTokenExpiresAt: number | null;
}

export interface Session {
  google: GoogleIdentity | null;
  github: GitHubAccount | null;
}

/** Short-lived state for one OAuth round trip (CSRF state + PKCE verifier). */
export interface OAuthState {
  provider: 'google' | 'github';
  state: string;
  codeVerifier: string;
  returnTo: string;
  /** Sign-in for the desktop app: where it waits (127.0.0.1) and its PKCE challenge. */
  desktop?: { port: number; challenge: string };
}

/**
 * GitHub tokens on their way to the desktop app: sealed, short-lived, and bound to the app's
 * PKCE challenge, so only the app that started the sign-in can exchange them.
 */
export interface DesktopHandoff {
  kind: 'desktop-handoff';
  challenge: string;
  account: GitHubAccount;
}

export const DESKTOP_HANDOFF_MAX_AGE_S = 120;

export function isDesktopHandoff(value: unknown): value is DesktopHandoff {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    value.kind === 'desktop-handoff' &&
    'challenge' in value &&
    'account' in value
  );
}

export const SESSION_COOKIE = 'glosa_session';
export const OAUTH_COOKIE = 'glosa_oauth';
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;
export const OAUTH_MAX_AGE_S = 60 * 10;

/** A 256-bit key from the secret. Web Crypto, so it runs in Node and in Workers alike. */
async function keyFrom(secret: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
}

export function createSealer(secret: string) {
  const keyPromise = keyFrom(secret);

  return {
    async seal(payload: object, maxAgeSeconds: number): Promise<string> {
      return new EncryptJWT({ data: payload })
        .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
        .setIssuedAt()
        .setExpirationTime(`${maxAgeSeconds}s`)
        .encrypt(await keyPromise);
    },
    async unseal(token: string | undefined): Promise<unknown> {
      if (!token) return null;
      try {
        const { payload } = await jwtDecrypt(token, await keyPromise);
        return payload.data ?? null;
      } catch {
        return null;
      }
    },
  };
}

export type Sealer = ReturnType<typeof createSealer>;

export function emptySession(): Session {
  return { google: null, github: null };
}

export function isSession(value: unknown): value is Session {
  return typeof value === 'object' && value !== null && 'google' in value && 'github' in value;
}

export function isOAuthState(value: unknown): value is OAuthState {
  return (
    typeof value === 'object' &&
    value !== null &&
    'provider' in value &&
    'state' in value &&
    'codeVerifier' in value
  );
}
