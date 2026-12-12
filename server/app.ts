import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import * as oidc from 'openid-client';
import type { ServerConfig } from './config.ts';
import type { Providers } from './providers.ts';
import {
  OAUTH_COOKIE,
  OAUTH_MAX_AGE_S,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  createSealer,
  emptySession,
  isOAuthState,
  isSession,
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

/** Revokes a GitHub App user token. Failures are logged, never shown: the session is cleared anyway. */
async function revokeGitHubToken(config: ServerConfig, accessToken: string): Promise<void> {
  const { clientId, clientSecret } = config.github;
  try {
    const res = await fetch(`https://api.github.com/applications/${clientId}/token`, {
      method: 'DELETE',
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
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

export function createApp(config: ServerConfig, providers: Providers) {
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

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        // CodeMirror injects its own <style> elements at runtime.
        styleSrc: ["'self'", "'unsafe-inline'"],
        // Documents may embed images from any https host, as Markdown on GitHub does.
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        fontSrc: ["'self'"],
        connectSrc: ["'self'", 'https://api.github.com'],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
      },
      referrerPolicy: 'strict-origin-when-cross-origin',
    }),
  );

  // ---- Public configuration for the web client -------------------------------------------

  app.get('/api/config', (c) =>
    c.json({
      googleEnabled: providers.google !== null,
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

  // ---- OAuth round trips -----------------------------------------------------------------

  app.get('/auth/:provider/start', async (c) => {
    const provider = c.req.param('provider');
    if (provider !== 'github' && provider !== 'google') return c.notFound();

    const oauth = await providerConfig(provider);
    if (!oauth) return c.notFound();

    const codeVerifier = oidc.randomPKCECodeVerifier();
    const state = oidc.randomState();
    const pending: OAuthState = {
      provider,
      state,
      codeVerifier,
      returnTo: safeReturnTo(c.req.query('returnTo')),
    };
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
  });

  app.get('/auth/:provider/callback', async (c) => {
    const provider = c.req.param('provider');
    if (provider !== 'github' && provider !== 'google') return c.notFound();

    const pending = await sealer.unseal(getCookie(c, OAUTH_COOKIE));
    deleteCookie(c, OAUTH_COOKIE, { path: '/' });
    const fail = (reason: string) => {
      console.error(`[auth] ${provider} callback failed: ${reason}`);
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
        session.github = account;
      }

      await writeSession(c, session);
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

  // ---- Static web app (production) -------------------------------------------------------

  if (existsSync(join(config.staticDir, 'index.html'))) {
    app.use('/assets/*', async (c, next) => {
      await next();
      c.header('Cache-Control', 'public, max-age=31536000, immutable');
    });
    app.use('*', serveStatic({ root: config.staticDir }));
    // Client-side routes fall back to the SPA shell.
    app.get('*', serveStatic({ path: join(config.staticDir, 'index.html') }));
  }

  return app;
}
