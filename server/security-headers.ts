/**
 * Security headers, defined once. The server sends them with its own responses; the build writes
 * them into dist/_headers so hosts that serve the static app themselves (Cloudflare Workers
 * static assets) send the same ones.
 */
export const CSP_DIRECTIVES: Record<string, string[]> = {
  'default-src': ["'self'"],
  // PostHog lazy-loads its recorder and surveys bundles from its assets CDN.
  'script-src': ["'self'", 'https://*.posthog.com'],
  // TipTap injects small <style> elements at runtime.
  'style-src': ["'self'", "'unsafe-inline'"],
  // Documents may embed images from any https host, as Markdown on GitHub does.
  'img-src': ["'self'", 'data:', 'blob:', 'https:'],
  'font-src': ["'self'"],
  'connect-src': ["'self'", 'https://api.github.com', 'https://*.posthog.com'],
  // PostHog session replay runs in a blob: worker.
  'worker-src': ["'self'", 'blob:'],
  'frame-ancestors': ["'none'"],
  'form-action': ["'self'"],
  'base-uri': ["'self'"],
  'object-src': ["'none'"],
};

export function contentSecurityPolicy(): string {
  return Object.entries(CSP_DIRECTIVES)
    .map(([name, values]) => `${name} ${values.join(' ')}`)
    .join('; ');
}

export const STATIC_HEADERS: Record<string, string> = {
  'Content-Security-Policy': contentSecurityPolicy(),
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/** The `_headers` file format used by Cloudflare (and Netlify). */
export function headersFile(): string {
  const all = Object.entries(STATIC_HEADERS)
    .map(([name, value]) => `  ${name}: ${value}`)
    .join('\n');
  return `/*\n${all}\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`;
}
