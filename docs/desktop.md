# Desktop app (macOS, preview)

`desktop/` wraps the web build in Electron. It has no server: the window loads the built files
from `app://glosa/`, and GitHub sign-in runs in Electron's main process.

## How it signs in

"Sign in with GitHub" has two ways, both without a client secret inside the app:

1. **Through the Glosa website** (when the build has `GLOSA_WEB_URL`): the website opens in the
   browser, you sign in with GitHub there as usual, and it sends a sealed, two-minute code back
   to the app on `127.0.0.1`. Only the app that started can exchange it (PKCE): the server keeps
   nothing. The app gets its own tokens (the browser's session isn't touched) and refreshes them
   through the website, which holds the client secret (`/auth/desktop/*` in `server/app.ts`).
2. **With a GitHub code** (device flow), chosen with "Use a code" while waiting, or always when
   the build has no website: github.com opens with the code already copied, and the app goes on
   by itself once you authorize it. These tokens are refreshed directly with GitHub.

Tokens are stored encrypted with Electron's `safeStorage` (the macOS keychain), in the app's
data folder. The page only ever receives short-lived access tokens. Google sign-in is web-only.
Analytics never runs in the desktop app. Unsaved changes live in the app's own IndexedDB.

## One-time setup

In the GitHub App's settings (github.com → Settings → Developer settings → GitHub Apps → your
app → General), tick **Enable Device Flow** and save (needed for "Use a code"). Signing in
through the website needs no change: it uses the website's usual callback URL. The client ID and app slug the build uses
are public; they come from `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_SLUG` in the environment or in
the repository's `.env`. The client secret is never read.

## Build and run

```sh
npm --prefix desktop install     # once: Electron and the packaging tools
GLOSA_WEB_URL=https://your-glosa.example npm run desktop   # build and open it
                                                          # (without GLOSA_WEB_URL: codes only)
npm run desktop:package          # build desktop/release/Glosa-<version>-arm64.dmg
```

The icon is `desktop/build/icon.svg` (the favicon's "G" and blue-pencil caret on the macOS icon
grid); after changing it, `npm --prefix desktop run icon` renders `icon.png`, which the package
uses for the app and the disk image.

The package is not signed or notarized yet. A copy built on your own Mac opens normally; one
downloaded from elsewhere needs right click → Open the first time. Signing needs an Apple
Developer ID.
