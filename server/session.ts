import { createHash } from 'node:crypto';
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
}

export const SESSION_COOKIE = 'glosa_session';
export const OAUTH_COOKIE = 'glosa_oauth';
export const SESSION_MAX_AGE_S = 60 * 60 * 24 * 30;
export const OAUTH_MAX_AGE_S = 60 * 10;

function keyFrom(secret: string): Uint8Array {
  return new Uint8Array(createHash('sha256').update(secret).digest());
}

export function createSealer(secret: string) {
  const key = keyFrom(secret);

  return {
    async seal(payload: object, maxAgeSeconds: number): Promise<string> {
      return new EncryptJWT({ data: payload })
        .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
        .setIssuedAt()
        .setExpirationTime(`${maxAgeSeconds}s`)
        .encrypt(key);
    },
    async unseal(token: string | undefined): Promise<unknown> {
      if (!token) return null;
      try {
        const { payload } = await jwtDecrypt(token, key);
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
