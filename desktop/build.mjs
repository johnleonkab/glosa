// Builds the desktop app: the main process and preload (esbuild) plus a copy of the web build.
// The GitHub App's client ID and slug are public; they come from the environment or ../.env.
// The client secret is never read: the desktop app signs in with the device flow.
import { build } from 'esbuild';
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';

function fromDotEnv(name) {
  if (process.env[name]) return process.env[name];
  if (!existsSync('../.env')) return undefined;
  const line = readFileSync('../.env', 'utf8')
    .split('\n')
    .find((l) => l.startsWith(`${name}=`));
  return line
    ?.slice(name.length + 1)
    .trim()
    .replace(/^["']|["']$/g, '');
}

const clientId = fromDotEnv('GITHUB_APP_CLIENT_ID');
const appSlug = fromDotEnv('GITHUB_APP_SLUG');
const sourceUrl = fromDotEnv('SOURCE_URL') || 'https://github.com/johnleonkab/glosa';
// The Glosa website to sign in through (its server holds the client secret). Optional: without
// it, the app signs in with GitHub codes only.
const webUrl = (process.env.GLOSA_WEB_URL ?? '').replace(/\/+$/, '');
if (!clientId || !appSlug) {
  console.error('Set GITHUB_APP_CLIENT_ID and GITHUB_APP_SLUG (in the environment or ../.env).');
  process.exit(1);
}
if (!existsSync('../dist/index.html')) {
  console.error('Build the web app first: npm run build:web (in the repository root).');
  process.exit(1);
}

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['electron'],
  logLevel: 'warning',
};
await build({
  ...common,
  entryPoints: ['main.ts'],
  outfile: 'dist/main.js',
  define: {
    GLOSA_CLIENT_ID: JSON.stringify(clientId),
    GLOSA_APP_SLUG: JSON.stringify(appSlug),
    GLOSA_SOURCE_URL: JSON.stringify(sourceUrl),
    GLOSA_WEB_URL: JSON.stringify(webUrl),
  },
});
await build({ ...common, entryPoints: ['preload.ts'], outfile: 'dist/preload.js' });

rmSync('web', { recursive: true, force: true });
cpSync('../dist', 'web', { recursive: true });
console.log('Desktop app built.');
