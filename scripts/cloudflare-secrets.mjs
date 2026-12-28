// Uploads Glosa's configuration to a Cloudflare Worker as encrypted secrets.
// Reads the local .env, never prints values, never writes them to disk.
//   node scripts/cloudflare-secrets.mjs https://glosa.<your-subdomain>.workers.dev
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const publicUrl = process.argv[2];
if (!publicUrl?.startsWith('https://')) {
  console.error('Usage: node scripts/cloudflare-secrets.mjs https://glosa.<subdomain>.workers.dev');
  process.exit(1);
}

const env = Object.fromEntries(
  readFileSync('.env', 'utf8')
    .split('\n')
    .map((line) => /^([A-Z_]+)=(.*)$/.exec(line.trim()))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);

const secrets = {
  PUBLIC_URL: publicUrl.replace(/\/$/, ''),
  // Production gets its own session key: dev sessions never work there.
  SESSION_SECRET: randomBytes(32).toString('base64url'),
  GITHUB_APP_CLIENT_ID: env.GITHUB_APP_CLIENT_ID,
  GITHUB_APP_CLIENT_SECRET: env.GITHUB_APP_CLIENT_SECRET,
  GITHUB_APP_SLUG: env.GITHUB_APP_SLUG,
  SOURCE_URL: env.SOURCE_URL || 'https://github.com/johnleonkab/glosa',
};
if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
  secrets.GOOGLE_CLIENT_ID = env.GOOGLE_CLIENT_ID;
  secrets.GOOGLE_CLIENT_SECRET = env.GOOGLE_CLIENT_SECRET;
}
if (env.GEMINI_API_KEY) {
  secrets.GEMINI_API_KEY = env.GEMINI_API_KEY;
  if (env.GEMINI_MODEL) secrets.GEMINI_MODEL = env.GEMINI_MODEL;
}

const missing = Object.entries(secrets)
  .filter(([, value]) => !value)
  .map(([key]) => key);
if (missing.length > 0) {
  console.error(`Missing in .env: ${missing.join(', ')}`);
  process.exit(1);
}

console.log(`Uploading ${Object.keys(secrets).join(', ')}`);
const child = spawn('npx', ['wrangler', 'secret', 'bulk'], {
  stdio: ['pipe', 'inherit', 'inherit'],
});
child.stdin.end(JSON.stringify(secrets));
child.on('exit', (code) => process.exit(code ?? 1));
