# Self-hosting Glosa

Glosa is one small, stateless Node server. It serves the web app and handles sign-in.
It has **no database**: documents live in GitHub, and the session lives in an encrypted cookie.
You can run it on your laptop or on any VPS.

## 1. Create a GitHub App

Each Glosa instance needs its own GitHub App. On GitHub go to
**Settings → Developer settings → GitHub Apps → New GitHub App** (or the same under an organization).

| Field                                                  | Value                                                                                                      |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| GitHub App name                                        | Anything unique, e.g. `Glosa (my-company)`                                                                 |
| Homepage URL                                           | Your `PUBLIC_URL`                                                                                          |
| Callback URL                                           | `<PUBLIC_URL>/auth/github/callback` (add `http://localhost:5173/auth/github/callback` too for development) |
| Expire user authorization tokens                       | ✅ on (Glosa refreshes tokens for you)                                                                     |
| Request user authorization (OAuth) during installation | ❌ off                                                                                                     |
| Enable Device Flow                                     | ✅ on (the future desktop app uses it)                                                                     |
| Setup URL                                              | `<PUBLIC_URL>/`, with **Redirect on update** ✅                                                            |
| Webhook → Active                                       | ❌ off                                                                                                     |

**Repository permissions**

| Permission          | Access         | Why                                         |
| ------------------- | -------------- | ------------------------------------------- |
| Contents            | Read and write | Read files, save versions, create drafts    |
| Pull requests       | Read and write | Publish proposals                           |
| Issues              | Read and write | Comments: each conversation is an issue     |
| Repository creation | Read and write | Create new spaces (repositories) from Glosa |
| Metadata            | Read-only      | Mandatory                                   |

No account or organization permissions are needed.

If you add a permission to an existing app (for example Issues, for comments), every account
that installed it has to accept the new permission on GitHub. Until then, comments show a
notice with a link to review the permissions.

Under **Where can this GitHub App be installed?** choose _Any account_ for a public instance,
or _Only on this account_ for a private one.

After creating it:

- Copy the **Client ID** → `GITHUB_APP_CLIENT_ID`
- **Generate a new client secret** → `GITHUB_APP_CLIENT_SECRET`
- The app's URL is `https://github.com/apps/<slug>`; copy `<slug>` → `GITHUB_APP_SLUG`

You do not need the app's private key: Glosa only acts on behalf of signed-in people.

## 2. (Optional) Google sign-in

Google sign-in only identifies the person. They still connect GitHub before they can open documents.

1. In Google Cloud Console, open **APIs & Services → OAuth consent screen** and configure it
   with the scopes `openid`, `email` and `profile`.
2. In **Credentials → Create credentials → OAuth client ID**, choose _Web application_.
3. Add the authorized redirect URI `<PUBLIC_URL>/auth/google/callback`
   (and `http://localhost:5173/auth/google/callback` for development).
4. Copy the client ID and secret to `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

Leave both empty to hide the Google button.

## (Optional) "What changed" recaps with Gemini

A button in the header summarizes what changed in a space since the person's last visit (a week at
most). It is off unless you set a key.

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) → `GEMINI_API_KEY`.
2. Optionally choose the model with `GEMINI_MODEL` (Gemini 3 or later; `gemini-3.8-flash` by default).

- **What is sent to Google:** when someone opens a recap, and only then, the messages of recent
  versions, the text of recent publish proposals and the main changed lines of files (at most
  120,000 characters), private repositories included. Check that Google's terms for your key suit
  your documents: free and paid tiers treat data differently.
- **The key stays on the server.** The browser reads the changes from GitHub and sends them to
  `POST /api/recap`; the server adds the instructions and calls Gemini. Nothing is stored.
- **Cost:** anyone who can sign in to your instance can ask for recaps, and Glosa keeps no state to
  count them. On a public instance, set a quota or a spending limit for the key in Google.
- The desktop app has no server, so it doesn't offer recaps.

## 3. Configure

```sh
cp .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"  # → SESSION_SECRET
```

Fill in `.env`. In production `PUBLIC_URL` is your public `https://` address.
Changing `SESSION_SECRET` signs everyone out.

## 4. Run

**Locally, for development**

```sh
npm install
npm run dev        # web on http://localhost:5173, auth server on :8787
```

**On a VPS with Docker (recommended)**

Any small Linux VPS works (1 GB of RAM is enough). On a fresh Ubuntu or Debian server:

```sh
curl -fsSL https://raw.githubusercontent.com/johnleonkab/glosa/main/deploy/setup-server.sh | sh
```

It installs Docker, opens ports 22/80/443 in the firewall and clones Glosa into `/opt/glosa`.
Then create `/opt/glosa/.env` (see `.env.example`) with:

- `GLOSA_DOMAIN`: your domain, or `<server-ip>.sslip.io` if you don't have one
  ([sslip.io](https://sslip.io) points any `<ip>.sslip.io` name at that IP, so HTTPS works)
- `PUBLIC_URL=https://<GLOSA_DOMAIN>`

and start it:

```sh
cd /opt/glosa && docker compose -f compose.prod.yaml up -d --build
```

[Caddy](https://caddyserver.com) serves Glosa over HTTPS and renews the certificate by itself.
Add `https://<GLOSA_DOMAIN>/auth/github/callback` (and the Google one, if you use it) to your
OAuth settings, and set the GitHub App's Setup URL to `https://<GLOSA_DOMAIN>/`.

To update: `cd /opt/glosa && git pull && docker compose -f compose.prod.yaml up -d --build`.

**On Cloudflare Workers (free tier, no server to manage)**

Cloudflare serves the web app as static files and runs the small sign-in server as a Worker.
The free plan is enough for Glosa, and you get `https://glosa.<your-subdomain>.workers.dev`.

```sh
npx wrangler login                       # once, opens the browser
npm run deploy:cloudflare                # builds dist/ and deploys the Worker
node scripts/cloudflare-secrets.mjs https://glosa.<your-subdomain>.workers.dev
```

The last command uploads your `.env` settings as encrypted Worker secrets (with a new
`SESSION_SECRET` for production). Then add `https://glosa.<your-subdomain>.workers.dev/auth/github/callback`
to your GitHub App, and set its Setup URL to the same address. A custom domain can be added later
in the Cloudflare dashboard (Workers → your Worker → Domains & Routes), then update `PUBLIC_URL`
and the callback URLs.

**On a VPS without Docker**

```sh
npm ci && npm run build && npm prune --omit=dev
npm start          # reads .env, serves dist/ and the auth routes
```

Run it under systemd or another process manager, behind the same reverse proxy.

## Analytics (optional)

### Link previews

`VITE_PUBLIC_SITE_URL` (e.g. `https://glosa.example.com`) is the instance's public address, read
**at build time** like the PostHog variables. It makes the link preview (X, LinkedIn, Slack,
WhatsApp) point to an absolute image (`/og.png`), which most of them require. Without it the
tags use relative addresses and some sites show no image.

Glosa can send product events to [PostHog](https://posthog.com). It is off unless you set a token.

- `VITE_PUBLIC_POSTHOG_PROJECT_TOKEN` and `VITE_PUBLIC_POSTHOG_HOST` (e.g. `https://eu.i.posthog.com`)
  turn on events from the browser. They are read **at build time**: set them before
  `npm run build` (on Cloudflare Workers Builds, add them as _build_ variables, not secrets).
  Without a token, PostHog is not even included in the build.
- `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` export a few server logs (server started, sign-in
  completed or failed). Only the Node server does this; on Cloudflare Workers use its own logs.

What is sent: named events such as "document created" or "version saved", the GitHub account id
and login, and uncaught errors. What is never sent: document text, names of spaces or files
(addresses are reduced to `/[space]/[document]`), emails, clicks or screen recordings. Nothing is
stored on the person's device, and browsers that send Global Privacy Control send nothing at all. If your PostHog host is not on
`*.posthog.com`, add it to `connect-src` and `script-src` in `server/security-headers.ts`.

## License obligations

Glosa is AGPL-3.0. Running it unmodified needs nothing from you. If you **modify** it and let
other people use it, publish your modified source and set `SOURCE_URL` to it: Glosa shows a
"Source code" link on the landing page and in Settings.

## Security notes

- Glosa needs HTTPS in production. Cookies are marked `Secure` when `PUBLIC_URL` is `https://`.
- The GitHub refresh token never reaches the browser. The browser only gets short-lived access
  tokens, kept in memory.
- A strict Content Security Policy is sent with every response. If you put a CDN or analytics in
  front, you will have to extend it in `server/app.ts`.
