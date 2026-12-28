// Glosa for macOS. The window shows the same web build, served from app://glosa/ (no server).
// GitHub sign-in runs here, in the main process; the page only asks for short-lived tokens.
import { app, BrowserWindow, clipboard, dialog, ipcMain, net, protocol, shell } from 'electron';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  clearTokens,
  exchangeWebCode,
  loadTokens,
  pollForTokens,
  refreshTokens,
  requestDeviceCode,
  saveTokens,
  type Tokens,
} from './github';

// Set at build time (build.mjs): public values of the GitHub App.
declare const GLOSA_CLIENT_ID: string;
declare const GLOSA_APP_SLUG: string;
declare const GLOSA_SOURCE_URL: string;
/** The Glosa website used to sign in; empty when this build only uses GitHub codes. */
declare const GLOSA_WEB_URL: string;

const ORIGIN = 'app://glosa';
const webRoot = join(__dirname, '..', 'web');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

/** Files of the web build; any other path is a route of the app, so index.html answers. */
function serve(request: Request): Promise<Response> {
  const path = normalize(decodeURIComponent(new URL(request.url).pathname)).replace(/^[/\\]+/, '');
  let file = join(webRoot, path);
  if (!file.startsWith(webRoot + sep) || !existsSync(file) || statSync(file).isDirectory()) {
    file = join(webRoot, 'index.html');
  }
  return net.fetch(pathToFileURL(file).toString());
}

// --- GitHub tokens -------------------------------------------------------------------------

let refreshing: Promise<Tokens | null> | null = null;

/** A valid access token, refreshed when it is about to expire. */
async function currentTokens(): Promise<Tokens | 'not_connected' | 'reauth_required'> {
  const tokens = loadTokens();
  if (!tokens) return 'not_connected';
  if (tokens.accessExpiresAt === null || tokens.accessExpiresAt - 60_000 > Date.now()) {
    return tokens;
  }
  refreshing ??= refreshTokens(GLOSA_CLIENT_ID, GLOSA_WEB_URL, tokens)
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  const fresh = await refreshing;
  if (!fresh) return 'reauth_required';
  saveTokens(fresh);
  return fresh;
}

interface SignInTexts {
  title: string;
  detail: string;
  cancel: string;
  webTitle: string;
  webDetail: string;
  useCode: string;
}

/** Waits on 127.0.0.1 for the Glosa website to send the sign-in back. */
function listenForCallback(web: string) {
  const outcome = Promise.withResolvers<{ code: string } | { error: true }>();
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/callback') {
      res.writeHead(404).end();
      return;
    }
    const code = url.searchParams.get('code');
    // The browser goes on to a page that says to come back to the app.
    res.writeHead(302, { Location: `${web}/desktop/signed-in${code ? '' : '?error=1'}` }).end();
    outcome.resolve(code ? { code } : { error: true });
  });
  const ready = new Promise<number>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve((server.address() as AddressInfo).port);
    });
  });
  return { ready, result: outcome.promise, close: () => server.close() };
}

function finishSignIn(window: BrowserWindow, tokens: Tokens) {
  saveTokens(tokens);
  app.focus({ steal: true });
  window.webContents.reload();
}

/**
 * Sign-in through the Glosa website: it opens in the browser, the person signs in with GitHub
 * as usual, and the website sends a sealed code back to 127.0.0.1. Only this app can exchange
 * it (PKCE). "Use a code" switches to GitHub's device flow, e.g. when the website is down.
 */
async function signInOnWeb(
  window: BrowserWindow,
  texts: SignInTexts,
): Promise<boolean | 'use-code'> {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const loopback = listenForCallback(GLOSA_WEB_URL);
  try {
    const port = await loopback.ready;
    await shell.openExternal(
      `${GLOSA_WEB_URL}/auth/desktop/start?port=${port}&challenge=${challenge}`,
    );
    const done = new AbortController();
    const choice = dialog
      .showMessageBox(window, {
        type: 'info',
        message: texts.webTitle,
        detail: texts.webDetail,
        buttons: [texts.useCode, texts.cancel],
        defaultId: 0,
        cancelId: 1,
        signal: done.signal,
      })
      .then(({ response }) => (response === 0 ? ('use-code' as const) : ('cancel' as const)));
    const outcome = await Promise.race([loopback.result, choice]);
    done.abort();
    if (outcome === 'use-code') return 'use-code';
    if (outcome === 'cancel' || 'error' in outcome) return false;
    const tokens = await exchangeWebCode(GLOSA_WEB_URL, outcome.code, verifier);
    if (!tokens) return false;
    finishSignIn(window, tokens);
    return true;
  } finally {
    loopback.close();
  }
}

/**
 * GitHub's device flow: github.com opens in the browser with the code already copied; the app
 * waits with a small note that only offers to cancel, and reloads itself once authorized.
 */
async function signInWithCode(window: BrowserWindow, texts: SignInTexts): Promise<boolean> {
  const code = await requestDeviceCode(GLOSA_CLIENT_ID);
  clipboard.writeText(code.userCode);
  await shell.openExternal(code.verificationUri);
  // `cancelled` stops waiting for GitHub; `done` closes the note once signed in.
  const cancelled = new AbortController();
  const done = new AbortController();
  void dialog
    .showMessageBox(window, {
      type: 'info',
      message: texts.title,
      detail: texts.detail.replace('{{code}}', code.userCode),
      buttons: [texts.cancel],
      signal: done.signal,
    })
    .then(() => {
      cancelled.abort();
    });
  const tokens = await pollForTokens(GLOSA_CLIENT_ID, code, cancelled.signal);
  done.abort();
  if (!tokens) return false;
  finishSignIn(window, tokens);
  return true;
}

let signingIn = false;

async function signIn(window: BrowserWindow, texts: SignInTexts): Promise<boolean> {
  if (signingIn) return false;
  signingIn = true;
  try {
    if (GLOSA_WEB_URL) {
      const outcome = await signInOnWeb(window, texts);
      if (outcome !== 'use-code') return outcome;
    }
    return await signInWithCode(window, texts);
  } finally {
    signingIn = false;
  }
}

function registerBridge() {
  ipcMain.handle('glosa:token', async () => {
    const tokens = await currentTokens();
    return typeof tokens === 'string'
      ? { error: tokens }
      : { token: tokens.access, expiresAt: tokens.accessExpiresAt };
  });

  ipcMain.handle('glosa:session', async () => {
    const tokens = await currentTokens();
    if (typeof tokens === 'string') return { github: null, google: null };
    const res = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${tokens.access}`, Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return { github: null, google: null };
    const user = (await res.json()) as {
      id: number;
      login: string;
      name: string | null;
      avatar_url: string;
    };
    return {
      github: { id: user.id, login: user.login, name: user.name, avatarUrl: user.avatar_url },
      google: null,
    };
  });

  ipcMain.handle('glosa:signIn', (event, texts: SignInTexts) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    return window ? signIn(window, texts) : false;
  });

  ipcMain.handle('glosa:signOut', () => {
    clearTokens();
  });

  ipcMain.handle('glosa:config', () => ({
    googleEnabled: false,
    // Recaps need the Glosa server, which holds the Gemini key.
    recapEnabled: false,
    sourceUrl: GLOSA_SOURCE_URL,
    githubAppInstallUrl: `https://github.com/apps/${GLOSA_APP_SLUG}/installations/new`,
  }));
}

// --- Window --------------------------------------------------------------------------------

/** Links that leave the app (GitHub, help pages) open in the browser. */
function openOutside(url: string) {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 760,
    minHeight: 520,
    title: 'Glosa',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) {
      event.preventDefault();
      openOutside(url);
    }
  });
  void window.loadURL(`${ORIGIN}/`);
}

void app.whenReady().then(() => {
  protocol.handle('app', serve);
  registerBridge();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
