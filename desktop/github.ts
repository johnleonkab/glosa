// GitHub sign-in for the desktop app: the device flow (no client secret needed, even to refresh)
// and the tokens, kept encrypted with Electron's safeStorage (the macOS keychain).
import { app, safeStorage } from 'electron';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Tokens {
  access: string;
  /** Milliseconds since epoch; null when the token doesn't expire. */
  accessExpiresAt: number | null;
  refresh: string | null;
  refreshExpiresAt: number | null;
  /**
   * How they were obtained, which decides how they are refreshed: device-flow tokens directly
   * with GitHub; tokens from the Glosa website through it (refreshing needs its client secret).
   * Missing in older files: device.
   */
  via?: 'device' | 'web';
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  error?: string;
  interval?: number;
}

export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  /** Seconds between polls. */
  interval: number;
  /** Seconds the code is valid. */
  expiresIn: number;
}

const file = () => join(app.getPath('userData'), 'github-session');

export function loadTokens(): Tokens | null {
  try {
    if (!existsSync(file())) return null;
    return JSON.parse(safeStorage.decryptString(readFileSync(file()))) as Tokens;
  } catch {
    return null;
  }
}

export function saveTokens(tokens: Tokens): void {
  writeFileSync(file(), safeStorage.encryptString(JSON.stringify(tokens)), { mode: 0o600 });
}

export function clearTokens(): void {
  rmSync(file(), { force: true });
}

async function post(url: string, params: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return res.json();
}

function toTokens(r: TokenResponse): Tokens | null {
  if (!r.access_token) return null;
  const now = Date.now();
  return {
    access: r.access_token,
    accessExpiresAt: r.expires_in ? now + r.expires_in * 1000 : null,
    refresh: r.refresh_token ?? null,
    refreshExpiresAt: r.refresh_token_expires_in ? now + r.refresh_token_expires_in * 1000 : null,
    via: 'device',
  };
}

interface WebTokens {
  accessToken?: string;
  accessTokenExpiresAt?: number | null;
  refreshToken?: string | null;
  refreshTokenExpiresAt?: number | null;
}

function fromWeb(r: WebTokens): Tokens | null {
  if (!r.accessToken) return null;
  return {
    access: r.accessToken,
    accessExpiresAt: r.accessTokenExpiresAt ?? null,
    refresh: r.refreshToken ?? null,
    refreshExpiresAt: r.refreshTokenExpiresAt ?? null,
    via: 'web',
  };
}

async function postJson(url: string, body: object): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) return null;
  return res.json();
}

/** Exchanges the sealed code the Glosa website sent back, proving it with the PKCE verifier. */
export async function exchangeWebCode(
  web: string,
  code: string,
  verifier: string,
): Promise<Tokens | null> {
  const r = (await postJson(`${web}/auth/desktop/token`, { code, verifier })) as WebTokens | null;
  return r ? fromWeb(r) : null;
}

export async function requestDeviceCode(clientId: string): Promise<DeviceCode> {
  const r = (await post('https://github.com/login/device/code', { client_id: clientId })) as {
    device_code: string;
    user_code: string;
    verification_uri: string;
    interval: number;
    expires_in: number;
  };
  return {
    deviceCode: r.device_code,
    userCode: r.user_code,
    verificationUri: r.verification_uri,
    interval: r.interval,
    expiresIn: r.expires_in,
  };
}

/** Waits, or stops early when `signal` aborts. */
const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * Waits until the person authorizes the code on github.com. Null if they deny it, it expires,
 * or `signal` aborts (they cancelled in the app).
 */
export async function pollForTokens(
  clientId: string,
  code: DeviceCode,
  signal?: AbortSignal,
): Promise<Tokens | null> {
  let interval = code.interval;
  const deadline = Date.now() + code.expiresIn * 1000;
  while (Date.now() < deadline) {
    await sleep(interval * 1000, signal);
    if (signal?.aborted) return null;
    const r = (await post('https://github.com/login/oauth/access_token', {
      client_id: clientId,
      device_code: code.deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    })) as TokenResponse;
    const tokens = toTokens(r);
    if (tokens) return tokens;
    if (r.error === 'authorization_pending') continue;
    if (r.error === 'slow_down') {
      interval = r.interval ?? interval + 5;
      continue;
    }
    return null;
  }
  return null;
}

/** A new access token from the refresh token. Null when it can't be refreshed. */
export async function refreshTokens(
  clientId: string,
  web: string,
  tokens: Tokens,
): Promise<Tokens | null> {
  if (!tokens.refresh) return null;
  if (tokens.refreshExpiresAt !== null && tokens.refreshExpiresAt < Date.now()) return null;
  if (tokens.via === 'web') {
    if (!web) return null;
    const r = (await postJson(`${web}/auth/desktop/refresh`, {
      refreshToken: tokens.refresh,
    })) as WebTokens | null;
    return r ? fromWeb(r) : null;
  }
  const r = (await post('https://github.com/login/oauth/access_token', {
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh,
  })) as TokenResponse;
  return toTokens(r);
}
