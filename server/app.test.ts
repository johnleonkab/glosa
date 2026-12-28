import { describe, expect, it } from 'vitest';
import { createApp, describeAuthError, safeReturnTo } from './app.ts';
import type { ServerConfig } from './config.ts';
import { createProviders } from './providers.ts';
import { createSealer, type DesktopHandoff } from './session.ts';
import * as oidc from 'openid-client';

const config: ServerConfig = {
  port: 0,
  publicUrl: new URL('http://localhost:5173'),
  sessionSecret: 'x'.repeat(32),
  staticDir: 'does-not-exist',
  sourceUrl: 'https://example.com/glosa',
  github: { clientId: 'Iv1.test', clientSecret: 'secret', appSlug: 'glosa-test' },
  google: null,
  gemini: null,
};
const app = createApp(config, createProviders(config));

describe('safeReturnTo', () => {
  it('keeps same-origin paths', () => {
    expect(safeReturnTo('/octo/notes?ref=main')).toBe('/octo/notes?ref=main');
  });
  it('rejects open redirects', () => {
    expect(safeReturnTo('//evil.example')).toBe('/');
    expect(safeReturnTo('https://evil.example')).toBe('/');
    expect(safeReturnTo('/\\evil.example')).toBe('/');
    expect(safeReturnTo(undefined)).toBe('/');
  });
});

describe('auth routes', () => {
  it('reports an empty session without a cookie', async () => {
    const res = await app.request('/api/session');
    expect(await res.json()).toEqual({ google: null, github: null });
  });

  it('redirects to GitHub with PKCE and state', async () => {
    const res = await app.request('/auth/github/start?returnTo=/a/b');
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get('location') ?? '');
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    expect(location.searchParams.get('state')).toBeTruthy();
    expect(location.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5173/auth/github/callback',
    );
    expect(res.headers.get('set-cookie')).toContain('HttpOnly');
  });

  it('publishes where the source code is (AGPL-3.0)', async () => {
    const res = await app.request('/api/config');
    expect(await res.json()).toMatchObject({ sourceUrl: 'https://example.com/glosa' });
  });

  it('hides Google when it is not configured', async () => {
    const res = await app.request('/auth/google/start');
    expect(res.status).toBe(404);
  });

  it('rejects disconnect requests without the CSRF header', async () => {
    const res = await app.request('/auth/github/disconnect', { method: 'POST' });
    expect(res.status).toBe(403);
  });

  it('disconnecting without a session just clears the cookie', async () => {
    const res = await app.request('/auth/google/disconnect', {
      method: 'POST',
      headers: { 'X-Glosa-Request': '1' },
    });
    expect(res.status).toBe(204);
  });

  it('rejects token requests without the CSRF header', async () => {
    const res = await app.request('/api/github/token', { method: 'POST' });
    expect(res.status).toBe(403);
  });

  it('rejects a callback that has no matching OAuth cookie', async () => {
    const res = await app.request('/auth/github/callback?code=abc&state=xyz');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?authError=github');
  });
});

describe('desktop sign-in', () => {
  const verifier = 'v'.repeat(43);

  it('rejects a start without a valid port or challenge', async () => {
    expect((await app.request('/auth/desktop/start?port=80&challenge=x')).status).toBe(400);
    expect((await app.request('/auth/desktop/start?port=50000&challenge=short')).status).toBe(400);
  });

  it('starts the GitHub sign-in with the usual callback', async () => {
    const challenge = await oidc.calculatePKCECodeChallenge(verifier);
    const res = await app.request(`/auth/desktop/start?port=50000&challenge=${challenge}`);
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get('location') ?? '');
    expect(location.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5173/auth/github/callback',
    );
    expect(res.headers.get('set-cookie')).toContain('glosa_oauth');
  });

  it('hands tokens only to the app that holds the verifier', async () => {
    const handoff: DesktopHandoff = {
      kind: 'desktop-handoff',
      challenge: await oidc.calculatePKCECodeChallenge(verifier),
      account: {
        id: 1,
        login: 'ana',
        name: null,
        avatarUrl: '',
        accessToken: 'ghu_x',
        accessTokenExpiresAt: null,
        refreshToken: null,
        refreshTokenExpiresAt: null,
      },
    };
    const code = await createSealer(config.sessionSecret).seal(handoff, 60);
    const exchange = (v: string) =>
      app.request('/auth/desktop/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, verifier: v }),
      });
    expect((await exchange('w'.repeat(43))).status).toBe(401);
    const ok = await exchange(verifier);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ login: 'ana', accessToken: 'ghu_x' });
  });

  it('refuses a code that is not a sealed handoff', async () => {
    const res = await app.request('/auth/desktop/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'nope', verifier }),
    });
    expect(res.status).toBe(401);
  });
});

describe('describeAuthError', () => {
  it("surfaces GitHub's error hidden inside openid-client's generic error", () => {
    const inner = Object.assign(
      new Error('"response" body "access_token" property must be a string'),
      {
        cause: {
          body: { error: 'bad_verification_code', error_description: 'The code is expired.' },
        },
      },
    );
    const outer = Object.assign(new Error('invalid response encountered'), { cause: inner });
    expect(describeAuthError(outer)).toBe('bad_verification_code: The code is expired.');
  });

  it('falls back to the chain of messages', () => {
    const err = new Error('outer', { cause: new Error('GitHub /user failed with 401') });
    expect(describeAuthError(err)).toBe('outer <- GitHub /user failed with 401');
  });
});
