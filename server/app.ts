import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import * as oidc from 'openid-client';
import type { ServerConfig } from './config.ts';
import type { Providers } from './providers.ts';
import { MAX_RECAP_BODY, parseRecapRequest, writeRecap } from './recap.ts';
import { STATIC_HEADERS } from './security-headers.ts';
import {
  DESKTOP_HANDOFF_MAX_AGE_S,
  isDesktopHandoff,
  OAUTH_COOKIE,
  OAUTH_MAX_AGE_S,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  createSealer,
  emptySession,
  isOAuthState,
  isSession,
  type DesktopHandoff,
  type GitHubAccount,
  type OAuthState,
  type Session,
} from './session.ts';

type Provider = OAuthState['provider'];

/** Refresh the GitHub token this long before it expires. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

/** Only same-origin relative paths are allowed as a post-login destination. */
export function safeReturnTo(value: string | undefined): string {
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  return value;
}

/**
 * GitHub answers token errors with HTTP 200 and an `error` field, which openid-client reports
 * only as "invalid response". Dig out GitHub's own error so the log says what went wrong.
 */
export function describeAuthError(error: unknown): string {
  let current: unknown = error;
  const messages: string[] = [];
  for (let depth = 0; depth < 4 && current; depth++) {
    if (typeof current !== 'object') break;
    const body = 'body' in current ? current.body : undefined;
    if (body && typeof body === 'object' && 'error' in body) {
      const desc = 'error_description' in body ? String(body.error_description) : '';
      return `${String(body.error)}${desc ? `: ${desc}` : ''}`;
    }
    if (current instanceof Error) messages.push(current.message);
    current = 'cause' in current ? current.cause : undefined;
  }
  return messages.join(' <- ') || String(error);
}

/** Optional structured log sink (Node entry only). Attributes must never carry secrets or user data. */
export type AppLog = (
  level: 'info' | 'warn' | 'error',
  message: string,
  attributes?: Record<string, string | number | boolean>,
) => void;

/** Revokes a GitHub App user token. Failures are logged, never shown: the session is cleared anyway. */
async function revokeGitHubToken(config: ServerConfig, accessToken: string): Promise<void> {
  const { clientId, clientSecret } = config.github;
  try {
    const res = await fetch(`https://api.github.com/applications/${clientId}/token`, {
      method: 'DELETE',
      headers: {
        Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'glosa',
      },
      body: JSON.stringify({ access_token: accessToken }),
    });
    if (!res.ok && res.status !== 404)
      console.warn(`[auth] GitHub token revoke returned ${res.status}`);
  } catch (error) {
    console.warn('[auth] GitHub token revoke failed:', error);
  }
}

function expiresAt(seconds: unknown): number | null {
  return typeof seconds === 'number' ? Date.now() + seconds * 1000 : null;
}

async function fetchGitHubUser(accessToken: string) {
  const res = await fetch('https://api.github.com/user', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'glosa',
    },
  });
  if (!res.ok) throw new Error(`GitHub /user failed with ${res.status}`);
  return (await res.json()) as {
    id: number;
    login: string;
    name: string | null;
    avatar_url: string;
  };
}

/**
 * The Glosa server: sign-in and session endpoints. Runtime-neutral (web standards only), so the
 * same app runs on Node (server/index.ts) and on Cloudflare Workers (server/worker.ts).
 */
export function createApp(config: ServerConfig, providers: Providers, log?: AppLog) {
  const app = new Hono();
  const sealer = createSealer(config.sessionSecret);
  const secure = config.publicUrl.protocol === 'https:';
  const callbackUrl = (provider: Provider) =>
    new URL(`/auth/${provider}/callback`, config.publicUrl).href;

  const cookieOptions = (maxAge: number) =>
    ({ httpOnly: true, secure, sameSite: 'Lax', path: '/', maxAge }) as const;

  async function readSession(c: Context): Promise<Session> {
    const data = await sealer.unseal(getCookie(c, SESSION_COOKIE));
    return isSession(data) ? data : emptySession();
  }

  async function writeSession(c: Context, session: Session) {
    if (!session.google && !session.github) {
      deleteCookie(c, SESSION_COOKIE, { path: '/' });
      return;
    }
    const value = await sealer.seal(session, SESSION_MAX_AGE_S);
    setCookie(c, SESSION_COOKIE, value, cookieOptions(SESSION_MAX_AGE_S));
  }

  async function providerConfig(provider: Provider) {
    if (provider === 'github') return providers.github;
    if (!providers.google) return null;
    return providers.google();
  }

  // The same security headers the static app gets (see security-headers.ts).
  app.use('*', async (c, next) => {
    await next();
    for (const [name, value] of Object.entries(STATIC_HEADERS)) c.header(name, value);
  });

  // ---- Public configuration for the web client -------------------------------------------

  app.get('/api/config', (c) =>
    c.json({
      googleEnabled: providers.google !== null,
      recapEnabled: config.gemini !== null,
      sourceUrl: config.sourceUrl,
      githubAppInstallUrl: `https://github.com/apps/${config.github.appSlug}/installations/new`,
    }),
  );

  app.get('/api/session', async (c) => {
    const session = await readSession(c);
    c.header('Cache-Control', 'no-store');
    return c.json({
      google: session.google,
      github: session.github && {
        id: session.github.id,
        login: session.github.login,
        name: session.github.name,
        avatarUrl: session.github.avatarUrl,
      },
    });
  });

  /**
   * Hands the browser a GitHub access token, refreshing it first when needed.
   * The refresh token never leaves the encrypted cookie.
   * The custom header blocks cross-site form posts (CSRF): browsers cannot add it cross-origin.
   */
  app.post('/api/github/token', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (c.req.header('X-Glosa-Request') !== '1') return c.json({ error: 'forbidden' }, 403);

    const session = await readSession(c);
    let account = session.github;
    if (!account) return c.json({ error: 'github_not_connected' }, 401);

    const expired =
      account.accessTokenExpiresAt !== null &&
      account.accessTokenExpiresAt - REFRESH_MARGIN_MS < Date.now();

    if (expired) {
      const refreshable =
        account.refreshToken !== null &&
        (account.refreshTokenExpiresAt === null || account.refreshTokenExpiresAt > Date.now());
      if (!refreshable || !account.refreshToken) {
        await writeSession(c, { ...session, github: null });
        return c.json({ error: 'github_reauth_required' }, 401);
      }
      try {
        const tokens = await oidc.refreshTokenGrant(providers.github, account.refreshToken);
        account = {
          ...account,
          accessToken: tokens.access_token,
          accessTokenExpiresAt: expiresAt(tokens.expires_in),
          refreshToken: tokens.refresh_token ?? null,
          refreshTokenExpiresAt: expiresAt(tokens.refresh_token_expires_in),
        };
        await writeSession(c, { ...session, github: account });
      } catch {
        await writeSession(c, { ...session, github: null });
        return c.json({ error: 'github_reauth_required' }, 401);
      }
    }

    return c.json({ token: account.accessToken, expiresAt: account.accessTokenExpiresAt });
  });

  // ---- "What changed" recaps --------------------------------------------------------------

  /** Only for people signed in with GitHub: every recap spends the instance's Gemini quota. */
  app.post(
    '/api/recap',
    bodyLimit({
      maxSize: MAX_RECAP_BODY,
      onError: (c) => c.json({ error: 'too_large' }, 413),
    }),
    async (c) => {
      c.header('Cache-Control', 'no-store');
      if (c.req.header('X-Glosa-Request') !== '1') return c.json({ error: 'forbidden' }, 403);
      if (!config.gemini) return c.json({ error: 'not_found' }, 404);
      const session = await readSession(c);
      if (!session.github) return c.json({ error: 'github_not_connected' }, 401);
      const request = parseRecapRequest(await c.req.json().catch(() => null));
      if (!request) return c.json({ error: 'bad_request' }, 400);

      const result = await writeRecap(config.gemini, request);
      if ('error' in result) {
        console.warn(`[recap] ${result.detail}`);
        log?.('warn', 'recap_failed', { reason: result.error });
        return c.json({ error: result.error }, result.error === 'busy' ? 503 : 502);
      }
      return c.json(result.summary);
    },
  );

  // ---- OAuth round trips -----------------------------------------------------------------

  /** Starts an OAuth round trip: a sealed cookie with the state and PKCE verifier, then away. */
  async function beginSignIn(
    c: Context,
    provider: Provider,
    extra: Pick<OAuthState, 'returnTo'> & Partial<Pick<OAuthState, 'desktop'>>,
  ) {
    const oauth = await providerConfig(provider);
    if (!oauth) return c.notFound();

    const codeVerifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const pending: OAuthState = { provider, state, codeVerifier, ...extra };
    setCookie(
      c,
      OAUTH_COOKIE,
      await sealer.seal(pending, OAUTH_MAX_AGE_S),
      cookieOptions(OAUTH_MAX_AGE_S),
    );

    const params: Record<string, string> = {
      redirect_uri: callbackUrl(provider),
      state,
      code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
      code_challenge_method: 'S256',
    };
    if (provider === 'google') params.scope = 'openid email profile';

    return c.redirect(oidc.buildAuthorizationUrl(oauth, params).href);
  }

  // ---- Desktop app sign-in through the web -----------------------------------------------
  // The app waits on 127.0.0.1:<port>. GitHub's tokens reach it sealed and bound to the app's
  // PKCE challenge; the app exchanges them with its verifier. The app's tokens are its own: the
  // browser's session is not touched (GitHub rotates refresh tokens, so they can't be shared).

  app.get('/auth/desktop/start', (c) => {
    const port = Number(c.req.query('port'));
    const challenge = c.req.query('challenge') ?? '';
    if (!Number.isInteger(port) || port < 1024 || port > 65535) {
      return c.json({ error: 'bad_port' }, 400);
    }
    if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) return c.json({ error: 'bad_challenge' }, 400);
    return beginSignIn(c, 'github', { returnTo: '/', desktop: { port, challenge } });
  });

  app.post('/auth/desktop/token', async (c) => {
    c.header('Cache-Control', 'no-store');
    const body = (await c.req.json().catch(() => null)) as {
      code?: unknown;
      verifier?: unknown;
    } | null;
    if (typeof body?.code !== 'string' || typeof body.verifier !== 'string') {
      return c.json({ error: 'bad_request' }, 400);
    }
    const handoff = await sealer.unseal(body.code);
    if (!isDesktopHandoff(handoff)) return c.json({ error: 'expired' }, 401);
    if ((await oidc.calculatePKCECodeChallenge(body.verifier)) !== handoff.challenge) {
      return c.json({ error: 'mismatch' }, 401);
    }
    log?.('info', 'auth_desktop_sign_in_completed');
    return c.json(handoff.account);
  });

  /** The desktop app can't refresh web-flow tokens itself: that needs the client secret. */
  app.post('/auth/desktop/refresh', async (c) => {
    c.header('Cache-Control', 'no-store');
    const body = (await c.req.json().catch(() => null)) as { refreshToken?: unknown } | null;
    if (typeof body?.refreshToken !== 'string') return c.json({ error: 'bad_request' }, 400);
    try {
      const tokens = await oidc.refreshTokenGrant(providers.github, body.refreshToken);
      return c.json({
        accessToken: tokens.access_token,
        accessTokenExpiresAt: expiresAt(tokens.expires_in),
        refreshToken: tokens.refresh_token ?? null,
        refreshTokenExpiresAt: expiresAt(tokens.refresh_token_expires_in),
      });
    } catch {
      return c.json({ error: 'reauth_required' }, 401);
    }
  });

  app.get('/auth/:provider/start', async (c) => {
    const provider = c.req.param('provider');
    if (provider !== 'github' && provider !== 'google') return c.notFound();
    return beginSignIn(c, provider, { returnTo: safeReturnTo(c.req.query('returnTo')) });
  });

  app.get('/auth/:provider/callback', async (c) => {
    const provider = c.req.param('provider');
    if (provider !== 'github' && provider !== 'google') return c.notFound();

    const pending = await sealer.unseal(getCookie(c, OAUTH_COOKIE));
    deleteCookie(c, OAUTH_COOKIE, { path: '/' });
    const desktop = isOAuthState(pending) ? pending.desktop : undefined;
    const fail = (reason: string) => {
      console.error(`[auth] ${provider} callback failed: ${reason}`);
      log?.('warn', 'auth_sign_in_failed', { provider });
      // The desktop app is waiting: tell it, so it stops.
      if (desktop) return c.redirect(`http://127.0.0.1:${desktop.port}/callback?error=1`);
      return c.redirect(`/?authError=${provider}`);
    };

    const providerError = c.req.query('error');
    if (providerError) {
      return fail(
        `provider returned "${providerError}": ${c.req.query('error_description') ?? ''}`,
      );
    }

    const oauth = await providerConfig(provider).catch((error: unknown) => {
      console.error(`[auth] ${provider} configuration failed:`, error);
      return null;
    });
    if (!oauth) return fail('provider configuration unavailable');
    if (!isOAuthState(pending) || pending.provider !== provider) {
      return fail(
        'missing or expired login cookie. Start the sign-in from the same address as PUBLIC_URL ' +
          `(${config.publicUrl.origin}) and finish it within ${OAUTH_MAX_AGE_S / 60} minutes.`,
      );
    }

    // Behind a proxy (or Vite in development) the request URL is internal;
    // the grant must be checked against the public callback URL.
    const incoming = new URL(c.req.url);
    const currentUrl = new URL(callbackUrl(provider));
    currentUrl.search = incoming.search;

    try {
      const tokens = await oidc.authorizationCodeGrant(oauth, currentUrl, {
        pkceCodeVerifier: pending.codeVerifier,
        expectedState: pending.state,
        ...(provider === 'google' ? { idTokenExpected: true } : {}),
      });
      const session = await readSession(c);

      if (provider === 'google') {
        const claims = tokens.claims();
        if (!claims) return fail('Google returned no ID token claims');
        const str = (v: unknown) => (typeof v === 'string' ? v : null);
        session.google = {
          sub: claims.sub,
          email: str(claims.email),
          name: str(claims.name),
          picture: str(claims.picture),
        };
      } else {
        const user = await fetchGitHubUser(tokens.access_token);
        const account: GitHubAccount = {
          id: user.id,
          login: user.login,
          name: user.name,
          avatarUrl: user.avatar_url,
          accessToken: tokens.access_token,
          accessTokenExpiresAt: expiresAt(tokens.expires_in),
          refreshToken: tokens.refresh_token ?? null,
          refreshTokenExpiresAt: expiresAt(tokens.refresh_token_expires_in),
        };
        if (desktop) {
          const handoff: DesktopHandoff = {
            kind: 'desktop-handoff',
            challenge: desktop.challenge,
            account,
          };
          const code = await sealer.seal(handoff, DESKTOP_HANDOFF_MAX_AGE_S);
          log?.('info', 'auth_desktop_handoff', { provider });
          return c.redirect(
            `http://127.0.0.1:${desktop.port}/callback?code=${encodeURIComponent(code)}`,
          );
        }
        session.github = account;
      }

      await writeSession(c, session);
      log?.('info', 'auth_sign_in_completed', { provider });
      return c.redirect(pending.returnTo);
    } catch (error) {
      return fail(describeAuthError(error));
    }
  });

  /**
   * Disconnects one account. GitHub's token is also revoked at GitHub (best effort), so it stops
   * working right away. Disconnecting the last account signs the person out.
   */
  app.post('/auth/:provider/disconnect', async (c) => {
    if (c.req.header('X-Glosa-Request') !== '1') return c.json({ error: 'forbidden' }, 403);
    const provider = c.req.param('provider');
    if (provider !== 'github' && provider !== 'google') return c.notFound();

    const session = await readSession(c);
    if (provider === 'github' && session.github) {
      await revokeGitHubToken(config, session.github.accessToken);
      session.github = null;
    }
    if (provider === 'google') session.google = null;
    await writeSession(c, session);
    return c.body(null, 204);
  });

  app.post('/auth/logout', (c) => {
    if (c.req.header('X-Glosa-Request') !== '1') return c.json({ error: 'forbidden' }, 403);
    deleteCookie(c, SESSION_COOKIE, { path: '/' });
    return c.body(null, 204);
  });

  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

  return app;
}
